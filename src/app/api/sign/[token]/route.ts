import { after, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabaseServer'
import { readJson } from '@/lib/partnerAdmin'
import { hashSetupToken, isWellFormedToken } from '@/lib/partnerSetup'
import { clientIp, completeJob, toJobView, type VerificationRow } from '@/lib/jobVerification'
import { sendJobCompleted } from '@/lib/jobMail'
import { parseChecklist, parseSignature } from '@/lib/verificationRules'

const INVALID = 'Dieser Link ist nicht mehr gültig. / هذا الرابط لم يعد صالحاً.'

type SignRequest = {
  id: string
  status: string
  partner_id: string
  partner_price: number | null
  service_type: string
  postcode: string
  city: string | null
  customer_email: string
  customer_name: string | null
  deleted_at: string | null
}

// The link is only valid after the partner entered the customer's code and until the customer signed.
async function findByToken(token: string) {
  if (!isWellFormedToken(token)) return null
  const { data: v } = await supabase
    .from('job_verifications')
    .select('request_id, arrived_at, arrival_distance_m, finished_at, duration_seconds, code_verified_at, code_locked_until, sign_link_sent_at, signed_at, signature_method, checklist')
    .eq('sign_token_hash', hashSetupToken(token))
    .maybeSingle()
  const row = v as VerificationRow | null
  if (!row || row.signed_at || !row.code_verified_at) return null
  const { data: r } = await supabase
    .from('requests')
    .select('id, status, partner_id, partner_price, service_type, postcode, city, customer_email, customer_name, deleted_at')
    .eq('id', row.request_id)
    .maybeSingle()
  const request = r as SignRequest | null
  if (!request || request.deleted_at || request.status !== 'in_progress' || !request.partner_id) return null
  return { row, request }
}

export async function GET(_request: Request, ctx: RouteContext<'/api/sign/[token]'>) {
  const found = await findByToken((await ctx.params).token)
  if (!found) return NextResponse.json({ error: INVALID }, { status: 404 })
  const { data: partner } = await supabase.from('partners').select('company_name').eq('id', found.request.partner_id).maybeSingle()
  return NextResponse.json({
    service_type: found.request.service_type,
    place: [found.request.postcode, found.request.city].filter(Boolean).join(' '),
    customer_name: found.request.customer_name,
    partner_name: (partner as { company_name?: string } | null)?.company_name ?? null,
    job: toJobView(found.row),
  })
}

// Body: { signature, signerName, checklist } – signature of the customer on his own phone.
export async function POST(request: Request, ctx: RouteContext<'/api/sign/[token]'>) {
  const found = await findByToken((await ctx.params).token)
  if (!found) return NextResponse.json({ error: INVALID }, { status: 404 })

  const body = await readJson<Record<string, unknown>>(request)
  const signature = parseSignature(body.signature)
  const checklist = parseChecklist(body.checklist)
  const signerName = typeof body.signerName === 'string' ? body.signerName.trim().slice(0, 100) : ''
  if (!checklist) return NextResponse.json({ error: 'checklist' }, { status: 400 })
  if (!signerName) return NextResponse.json({ error: 'name' }, { status: 400 })
  if (!signature) return NextResponse.json({ error: 'signature' }, { status: 400 })

  try {
    const done = await completeJob(found.request, {
      signature,
      signerName,
      checklist,
      method: 'customer_link',
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent')?.slice(0, 300) ?? null,
    })
    if (!done) return NextResponse.json({ error: INVALID }, { status: 409 })
    const r = found.request
    after(() =>
      sendJobCompleted({ to: r.customer_email, name: r.customer_name, service: r.service_type, durationSeconds: done.row.duration_seconds }).catch(
        (err) => console.error('Completion email failed', err),
      ),
    )
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Remote signature failed:', err)
    return NextResponse.json({ error: 'Server-Fehler.' }, { status: 500 })
  }
}
