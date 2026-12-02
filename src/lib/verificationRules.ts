// Rules and types of the photo-free job verification, shared by server routes and client components.
// Kein Foto - Nur GPS + Code + Unterschrift / بدون صور - فقط GPS + كود + توقيع

export const NO_PHOTO_TEXT_DE = 'Kein Foto - Nur GPS + Code + Unterschrift'
export const NO_PHOTO_TEXT_AR = 'بدون صور - فقط GPS + كود + توقيع'
export const NO_PHOTO_TEXT = `${NO_PHOTO_TEXT_DE} / ${NO_PHOTO_TEXT_AR}`

export const MAX_ARRIVAL_DISTANCE_M = 100
export const MAX_CODE_ATTEMPTS = 5
export const CODE_LOCK_MINUTES = 15
export const MAX_SIGNATURE_BYTES = 200_000
export const DEFAULT_COMMISSION_PERCENT = 15
// sessionStorage key: the booking page hands the completion code to /danke without putting it into the URL.
export const BOOKING_CODE_KEY = 'klarfix-booking-code'

export const CHECKLIST = [
  { key: 'bad', de: 'Bad', ar: 'الحمام', en: 'Bathroom' },
  { key: 'kueche', de: 'Küche', ar: 'المطبخ', en: 'Kitchen' },
  { key: 'boden', de: 'Boden', ar: 'الأرضية', en: 'Floor' },
] as const
export type ChecklistKey = (typeof CHECKLIST)[number]['key']
export type Checklist = Record<ChecklistKey, boolean>

export type SignatureMethod = 'partner_device' | 'customer_link'

export type Payout = {
  gross_amount: number | null
  commission_percent: number
  commission_amount: number | null
  net_amount: number | null
  status: 'released' | 'price_missing' | 'paid'
  released_at: string
}

// What partners and customers may see of a verification. Never contains the completion code.
export type JobView = {
  arrived_at: string | null
  arrival_distance_m: number | null
  finished_at: string | null
  duration_seconds: number | null
  code_verified_at: string | null
  code_locked_until: string | null
  sign_link_sent_at: string | null
  signed_at: string | null
  signature_method: SignatureMethod | null
  checklist: Checklist | null
}

export type JobPhase = 'not_started' | 'running' | 'awaiting_code' | 'awaiting_signature' | 'completed'

export function jobPhase(job: JobView | null): JobPhase {
  if (!job?.arrived_at) return 'not_started'
  if (!job.finished_at) return 'running'
  if (!job.code_verified_at) return 'awaiting_code'
  if (!job.signed_at) return 'awaiting_signature'
  return 'completed'
}

export const isCode = (v: unknown): v is string => typeof v === 'string' && /^\d{4}$/.test(v)

export function parseChecklist(value: unknown): Checklist | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  // Every point has to be confirmed by the customer, otherwise there is no completion.
  return CHECKLIST.every((c) => v[c.key] === true) ? { bad: true, kueche: true, boden: true } : null
}

export function parseSignature(value: unknown) {
  if (typeof value !== 'string' || !value.startsWith('data:image/png;base64,')) return null
  if (value.length > MAX_SIGNATURE_BYTES) return null
  return /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value) ? value : null
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
}
