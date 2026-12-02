// Server-only: photo-free job verification (GPS + timer + 4-digit customer code + signature) and partner payouts.
// The completion code never leaves the server except to the customer (booking page/email) and the admin.
import { randomInt } from 'crypto'
import { supabase } from '@/lib/supabaseServer'
import { safeEqual } from '@/lib/adminAuth'
import { parseMessage } from '@/lib/requests'
import {
  CODE_LOCK_MINUTES,
  DEFAULT_COMMISSION_PERCENT,
  MAX_CODE_ATTEMPTS,
  type Checklist,
  type JobView,
  type Payout,
  type SignatureMethod,
} from '@/lib/verificationRules'

export type VerificationRow = {
  request_id: string
  completion_code: string
  code_attempts: number
  code_locked_until: string | null
  code_verified_at: string | null
  target_lat: number | null
  target_lng: number | null
  arrived_at: string | null
  arrival_lat: number | null
  arrival_lng: number | null
  arrival_accuracy_m: number | null
  arrival_distance_m: number | null
  finished_at: string | null
  duration_seconds: number | null
  signature_data: string | null
  signer_name: string | null
  signature_method: SignatureMethod | null
  signed_at: string | null
  signature_ip: string | null
  signature_user_agent: string | null
  checklist: Checklist | null
  sign_token_hash: string | null
  sign_link_sent_at: string | null
  created_at: string
}

// Everything except the signature image (only loaded where it is shown).
const COLUMNS =
  'request_id, completion_code, code_attempts, code_locked_until, code_verified_at, target_lat, target_lng, arrived_at, arrival_lat, arrival_lng, arrival_accuracy_m, arrival_distance_m, finished_at, duration_seconds, signer_name, signature_method, signed_at, signature_ip, signature_user_agent, checklist, sign_token_hash, sign_link_sent_at, created_at'
const PAYOUT_COLUMNS = 'request_id, partner_id, gross_amount, commission_percent, commission_amount, net_amount, status, released_at'

export const generateCode = () => String(randomInt(0, 10000)).padStart(4, '0')

export async function createVerification(requestId: string) {
  const code = generateCode()
  const { error } = await supabase.from('job_verifications').insert({ request_id: requestId, completion_code: code })
  if (error) throw new Error(error.message)
  return code
}

export async function loadVerification(requestId: string, withSignature = false) {
  const { data, error } = await supabase
    .from('job_verifications')
    .select(withSignature ? `${COLUMNS}, signature_data` : COLUMNS)
    .eq('request_id', requestId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data as VerificationRow | null
}

// Bookings from before the verification system have no code yet: it is created now and only sent to the customer.
export async function ensureVerification(requestId: string) {
  const existing = await loadVerification(requestId)
  if (existing) return { row: existing, newCode: null }
  const code = await createVerification(requestId).catch(async (err: Error) => {
    // Created in parallel by a second click: use that row.
    if (/duplicate|23505/i.test(err.message)) return null
    throw err
  })
  const row = await loadVerification(requestId)
  if (!row) throw new Error('verification row missing')
  return { row, newCode: code }
}

export async function updateVerification(requestId: string, values: Record<string, unknown>, guard?: (q: VerificationQuery) => VerificationQuery) {
  let query = supabase
    .from('job_verifications')
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq('request_id', requestId)
  if (guard) query = guard(query)
  const { data, error } = await query.select(COLUMNS)
  if (error) throw new Error(error.message)
  return ((data ?? []) as unknown as VerificationRow[])[0] ?? null
}
type VerificationQuery = ReturnType<ReturnType<typeof supabase.from>['update']>

export async function logEvent(
  requestId: string,
  event: string,
  extra: { partnerId?: string | null; lat?: number; lng?: number; accuracy?: number | null; distance?: number | null; details?: Record<string, unknown> } = {},
) {
  const { error } = await supabase.from('job_events').insert({
    request_id: requestId,
    partner_id: extra.partnerId ?? null,
    event,
    lat: extra.lat ?? null,
    lng: extra.lng ?? null,
    accuracy_m: extra.accuracy ?? null,
    distance_m: extra.distance ?? null,
    details: extra.details ?? null,
  })
  if (error) console.error('Job event log failed:', error.message)
}

// --- GPS ---

export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function parseCoords(body: { lat?: unknown; lng?: unknown; accuracy?: unknown }) {
  const lat = Number(body.lat)
  const lng = Number(body.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  const accuracy = Number(body.accuracy)
  return { lat, lng, accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? Math.round(accuracy) : null }
}

// "Straße 1, 3. OG links, 70173 Stuttgart" -> "Straße 1, 70173 Stuttgart" (floor details confuse geocoders).
const geocodeQuery = (address: string) => {
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean)
  return parts.length > 2 ? `${parts[0]}, ${parts[parts.length - 1]}` : parts.join(', ')
}

async function geocode(address: string): Promise<{ lat: number; lng: number } | null> {
  const q = encodeURIComponent(geocodeQuery(address))
  const headers = { 'User-Agent': 'KlarFix/1.0 (job verification)', 'Accept-Language': 'de' }
  try {
    const res = await fetch(`https://photon.komoot.io/api/?q=${q}&limit=1&lang=de&bbox=5.8,47.2,15.0,55.0`, { headers, cache: 'no-store' })
    if (res.ok) {
      const data = (await res.json()) as { features?: { geometry?: { coordinates?: [number, number] } }[] }
      const c = data.features?.[0]?.geometry?.coordinates
      if (c) return { lat: c[1], lng: c[0] }
    }
  } catch (err) {
    console.error('Photon geocoding failed', err)
  }
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=de&q=${q}`, { headers, cache: 'no-store' })
    if (res.ok) {
      const data = (await res.json()) as { lat: string; lon: string }[]
      if (data[0]) return { lat: Number(data[0].lat), lng: Number(data[0].lon) }
    }
  } catch (err) {
    console.error('Nominatim geocoding failed', err)
  }
  return null
}

// Coordinates of the customer's address, geocoded once and stored with the verification.
export async function targetCoords(row: VerificationRow, request: { customer_address: string | null; message: string | null }) {
  if (row.target_lat !== null && row.target_lng !== null) return { lat: row.target_lat, lng: row.target_lng }
  const address = request.customer_address ?? parseMessage(request.message).address
  if (!address) return null
  const coords = await geocode(address)
  if (coords) await updateVerification(row.request_id, { target_lat: coords.lat, target_lng: coords.lng })
  return coords
}

// --- Code ---

export type CodeResult = { ok: true; row: VerificationRow } | { ok: false; locked: boolean; attemptsLeft: number; lockedUntil: string | null }

export async function checkCode(row: VerificationRow, code: string, partnerId: string): Promise<CodeResult> {
  if (row.code_locked_until && new Date(row.code_locked_until).getTime() > Date.now()) {
    return { ok: false, locked: true, attemptsLeft: 0, lockedUntil: row.code_locked_until }
  }
  if (safeEqual(code, row.completion_code)) {
    const updated = await updateVerification(
      row.request_id,
      { code_verified_at: new Date().toISOString(), code_attempts: 0, code_locked_until: null },
      (q) => q.is('code_verified_at', null),
    )
    await logEvent(row.request_id, 'code_verified', { partnerId })
    return updated ? { ok: true, row: updated } : { ok: true, row }
  }
  const attempts = row.code_attempts + 1
  const lock = attempts >= MAX_CODE_ATTEMPTS
  const lockedUntil = lock ? new Date(Date.now() + CODE_LOCK_MINUTES * 60_000).toISOString() : null
  await updateVerification(row.request_id, { code_attempts: lock ? 0 : attempts, code_locked_until: lockedUntil })
  await logEvent(row.request_id, lock ? 'code_locked' : 'code_failed', { partnerId, details: { attempt: attempts } })
  return { ok: false, locked: lock, attemptsLeft: lock ? 0 : MAX_CODE_ATTEMPTS - attempts, lockedUntil }
}

// --- Signature + payout ---

export async function commissionPercent() {
  const { data } = await supabase.from('admin_settings').select('value').eq('key', 'commission_percent').maybeSingle()
  const value = Number((data as { value?: string } | null)?.value)
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : DEFAULT_COMMISSION_PERCENT
}

const round2 = (v: number) => Math.round(v * 100) / 100

async function releasePayout(request: { id: string; partner_id: string; partner_price: number | null }) {
  const percent = await commissionPercent()
  const gross = request.partner_price === null ? null : Number(request.partner_price)
  const commission = gross === null ? null : round2((gross * percent) / 100)
  const row = {
    request_id: request.id,
    partner_id: request.partner_id,
    gross_amount: gross,
    commission_percent: percent,
    commission_amount: commission,
    net_amount: gross === null || commission === null ? null : round2(gross - commission),
    // Admin-assigned jobs (legacy) can have no price: the admin has to check those manually.
    status: gross === null ? 'price_missing' : 'released',
  }
  const { error } = await supabase.from('partner_payouts').upsert(row, { onConflict: 'request_id', ignoreDuplicates: true })
  if (error) console.error('Payout release failed:', error.message)
  return row
}

export type CompletionInput = {
  signature: string
  signerName: string
  checklist: Checklist
  method: SignatureMethod
  ip: string | null
  userAgent: string | null
}

// Order: signature (only once, only after the code) -> status "done" -> payout to the partner minus commission.
export async function completeJob(
  request: { id: string; partner_id: string; partner_price: number | null },
  input: CompletionInput,
) {
  const signed = await updateVerification(
    request.id,
    {
      signature_data: input.signature,
      signer_name: input.signerName,
      checklist: input.checklist,
      signature_method: input.method,
      signed_at: new Date().toISOString(),
      signature_ip: input.ip,
      signature_user_agent: input.userAgent,
      sign_token_hash: null,
    },
    (q) => q.is('signed_at', null).not('code_verified_at', 'is', null),
  )
  if (!signed) return null

  const { error } = await supabase.from('requests').update({ status: 'done' }).eq('id', request.id).eq('status', 'in_progress')
  if (error) console.error('Request completion failed:', error.message)
  const payout = await releasePayout(request)
  await logEvent(request.id, 'signed', { partnerId: request.partner_id, details: { method: input.method, signer: input.signerName } })
  await logEvent(request.id, 'payout_released', { partnerId: request.partner_id, details: { ...payout } })
  return { row: signed, payout }
}

// --- Views ---

export function toJobView(row: VerificationRow | null): JobView | null {
  if (!row) return null
  return {
    arrived_at: row.arrived_at,
    arrival_distance_m: row.arrival_distance_m,
    finished_at: row.finished_at,
    duration_seconds: row.duration_seconds,
    code_verified_at: row.code_verified_at,
    code_locked_until: row.code_locked_until,
    sign_link_sent_at: row.sign_link_sent_at,
    signed_at: row.signed_at,
    signature_method: row.signature_method,
    checklist: row.checklist,
  }
}

const toPayout = (p: Record<string, unknown>): Payout => ({
  gross_amount: p.gross_amount === null ? null : Number(p.gross_amount),
  commission_percent: Number(p.commission_percent),
  commission_amount: p.commission_amount === null ? null : Number(p.commission_amount),
  net_amount: p.net_amount === null ? null : Number(p.net_amount),
  status: p.status as Payout['status'],
  released_at: p.released_at as string,
})

// Jobs + payouts for several requests. A missing table (migration not run yet) must not break the dashboards.
export async function loadJobs(requestIds: string[]) {
  const jobs = new Map<string, JobView>()
  const payouts = new Map<string, Payout>()
  if (requestIds.length === 0) return { jobs, payouts }
  const [v, p] = await Promise.all([
    supabase.from('job_verifications').select(COLUMNS).in('request_id', requestIds),
    supabase.from('partner_payouts').select(PAYOUT_COLUMNS).in('request_id', requestIds),
  ])
  if (v.error) console.error('Job verifications load failed:', v.error.message)
  if (p.error) console.error('Payouts load failed:', p.error.message)
  for (const row of (v.data ?? []) as unknown as VerificationRow[]) jobs.set(row.request_id, toJobView(row)!)
  for (const row of (p.data ?? []) as Record<string, unknown>[]) payouts.set(row.request_id as string, toPayout(row))
  return { jobs, payouts }
}

export async function loadPayout(requestId: string) {
  const { data } = await supabase.from('partner_payouts').select(PAYOUT_COLUMNS).eq('request_id', requestId).maybeSingle()
  return data ? toPayout(data as Record<string, unknown>) : null
}

export async function listPayouts() {
  const { data, error } = await supabase
    .from('partner_payouts')
    .select(`${PAYOUT_COLUMNS}, partners(company_name), requests(service_type, postcode, customer_name)`)
    .order('released_at', { ascending: false })
    .limit(500)
  if (error) throw new Error(error.message)
  type Joined<T> = T | T[] | null
  const one = <T,>(v: Joined<T>) => (Array.isArray(v) ? v[0] : v) ?? null
  return ((data ?? []) as unknown as (Record<string, unknown> & {
    partners: Joined<{ company_name: string }>
    requests: Joined<{ service_type: string; postcode: string; customer_name: string | null }>
  })[]).map((r) => ({
    ...toPayout(r),
    request_id: r.request_id as string,
    partner_id: r.partner_id as string,
    partner_name: one(r.partners)?.company_name ?? '–',
    service_type: one(r.requests)?.service_type ?? '–',
    postcode: one(r.requests)?.postcode ?? '',
    customer_name: one(r.requests)?.customer_name ?? null,
  }))
}

export async function listEvents(requestId: string) {
  const { data, error } = await supabase
    .from('job_events')
    .select('event, lat, lng, accuracy_m, distance_m, details, created_at')
    .eq('request_id', requestId)
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  return data ?? []
}

export const clientIp = (request: Request) => request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null
