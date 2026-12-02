import { after, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabaseServer'
import { requirePartner } from '@/lib/session'
import { readJson } from '@/lib/partnerAdmin'
import { createSetupToken } from '@/lib/partnerSetup'
import { siteUrl } from '@/lib/siteUrl'
import { WORK_STATUSES, type RequestStatus } from '@/lib/requests'
import {
  checkCode,
  clientIp,
  completeJob,
  distanceMeters,
  ensureVerification,
  loadPayout,
  loadVerification,
  logEvent,
  parseCoords,
  targetCoords,
  toJobView,
  updateVerification,
} from '@/lib/jobVerification'
import { sendJobCompleted, sendPartnerArrived, sendSignLink } from '@/lib/jobMail'
import { sendSms, smsConfigured, toE164 } from '@/lib/sms'
import { MAX_ARRIVAL_DISTANCE_M, isCode, parseChecklist, parseSignature } from '@/lib/verificationRules'

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v)
const SIGN_LINK_COOLDOWN_MS = 60_000

type JobRequest = {
  id: string
  status: RequestStatus
  partner_id: string
  partner_price: number | null
  customer_address: string | null
  customer_email: string
  customer_name: string | null
  customer_phone: string | null
  service_type: string
  message: string | null
  deleted_at: string | null
}

const fail = (error: string, status: number, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status })

// Photo-free verification of a job by the assigned partner (Kein Foto - Nur GPS + Code + Unterschrift).
// Body: { action: 'arrive', lat, lng, accuracy } | { action: 'finish' } | { action: 'code', code }
//     | { action: 'sign', signature, signerName, checklist } | { action: 'send-sign-link' }
export async function POST(request: Request, ctx: RouteContext<'/api/partner/requests/[id]/verification'>) {
  const session = await requirePartner()
  if ('response' in session) return session.response
  const { partner } = session
  if (!partner.verified || partner.is_blocked) return fail('Kein Zugriff.', 403)

  const { id } = await ctx.params
  if (!isUuid(id)) return fail('Auftrag nicht gefunden.', 404)

  const { data } = await supabase
    .from('requests')
    .select('id, status, partner_id, partner_price, customer_address, customer_email, customer_name, customer_phone, service_type, message, deleted_at')
    .eq('id', id)
    .maybeSingle()
  const job = data as JobRequest | null
  if (!job || job.deleted_at || job.partner_id !== partner.id) return fail('Auftrag nicht gefunden.', 404)
  if (!WORK_STATUSES.includes(job.status)) return fail('Dieser Auftrag kann nicht mehr bearbeitet werden.', 409)

  const body = await readJson<Record<string, unknown>>(request)
  const action = body.action

  try {
    if (action === 'arrive') {
      if (job.status === 'in_progress') return fail('Sie sind bereits eingecheckt.', 409)
      const coords = parseCoords(body)
      if (!coords) return fail('GPS-Position fehlt. Bitte Standortfreigabe erlauben.', 400)

      const { row, newCode } = await ensureVerification(id)
      if (row.arrived_at) return fail('Sie sind bereits eingecheckt.', 409)
      const target = await targetCoords(row, job)
      if (!target) {
        await logEvent(id, 'arrival_rejected', {
          partnerId: partner.id,
          lat: coords.lat,
          lng: coords.lng,
          accuracy: coords.accuracy,
          details: { reason: 'address_not_found' },
        })
        return fail('Die Kundenadresse konnte nicht geortet werden. Bitte KlarFix kontaktieren.', 422, { reason: 'address_not_found' })
      }
      const distance = Math.round(distanceMeters(coords, target))
      if (distance > MAX_ARRIVAL_DISTANCE_M) {
        await logEvent(id, 'arrival_rejected', { partnerId: partner.id, lat: coords.lat, lng: coords.lng, accuracy: coords.accuracy, distance })
        return fail(`Zu weit entfernt (${distance} m). Erlaubt sind max. ${MAX_ARRIVAL_DISTANCE_M} m zur Kundenadresse.`, 422, {
          reason: 'too_far',
          distance,
        })
      }

      const now = new Date().toISOString()
      const updated = await updateVerification(
        id,
        { arrived_at: now, arrival_lat: coords.lat, arrival_lng: coords.lng, arrival_accuracy_m: coords.accuracy, arrival_distance_m: distance },
        (q) => q.is('arrived_at', null),
      )
      if (!updated) return fail('Sie sind bereits eingecheckt.', 409)
      const { error: statusError } = await supabase.from('requests').update({ status: 'in_progress' }).eq('id', id).in('status', ['offer_accepted', 'assigned'])
      if (statusError) console.error('Request in_progress update failed:', statusError.message)
      await logEvent(id, 'arrived', { partnerId: partner.id, lat: coords.lat, lng: coords.lng, accuracy: coords.accuracy, distance })
      after(() =>
        sendPartnerArrived({
          to: job.customer_email,
          name: job.customer_name,
          service: job.service_type,
          arrivedAt: now,
          code: newCode ?? undefined,
        }).catch((err) => console.error('Arrival email failed', err)),
      )
      return NextResponse.json({ ok: true, job: toJobView(updated) })
    }

    const row = await loadVerification(id)
    if (!row?.arrived_at || job.status !== 'in_progress') return fail('Bitte zuerst „Ich bin da“ drücken.', 409)

    if (action === 'finish') {
      if (row.finished_at) return fail('Die Reinigung ist bereits als fertig gemeldet.', 409)
      const now = new Date()
      const duration = Math.round((now.getTime() - new Date(row.arrived_at).getTime()) / 1000)
      const updated = await updateVerification(id, { finished_at: now.toISOString(), duration_seconds: duration }, (q) => q.is('finished_at', null))
      if (!updated) return fail('Die Reinigung ist bereits als fertig gemeldet.', 409)
      await logEvent(id, 'finished', { partnerId: partner.id, details: { duration_seconds: duration } })
      return NextResponse.json({ ok: true, job: toJobView(updated) })
    }

    if (!row.finished_at) return fail('Bitte zuerst „Reinigung fertig“ drücken.', 409)

    if (action === 'code') {
      if (row.code_verified_at) return NextResponse.json({ ok: true, job: toJobView(row) })
      if (!isCode(body.code)) return fail('Bitte den 4-stelligen Code des Kunden eingeben.', 400)
      const result = await checkCode(row, body.code, partner.id)
      if (!result.ok) {
        return result.locked
          ? fail('Zu viele falsche Versuche. Code-Eingabe ist vorübergehend gesperrt.', 429, { lockedUntil: result.lockedUntil })
          : fail(`Falscher Code. Noch ${result.attemptsLeft} Versuche.`, 422, { attemptsLeft: result.attemptsLeft })
      }
      return NextResponse.json({ ok: true, job: toJobView(result.row) })
    }

    if (!row.code_verified_at) return fail('Ohne Code kein Abschluss. Bitte zuerst den Kunden-Code eingeben.', 409)
    if (row.signed_at) return fail('Der Kunde hat bereits unterschrieben.', 409)

    if (action === 'send-sign-link') {
      if (row.sign_link_sent_at && Date.now() - new Date(row.sign_link_sent_at).getTime() < SIGN_LINK_COOLDOWN_MS) {
        return fail('Der Link wurde gerade erst gesendet. Bitte kurz warten.', 429)
      }
      const { token, hash } = createSetupToken()
      const updated = await updateVerification(id, { sign_token_hash: hash, sign_link_sent_at: new Date().toISOString() }, (q) => q.is('signed_at', null))
      if (!updated) return fail('Der Kunde hat bereits unterschrieben.', 409)
      await logEvent(id, 'sign_link_sent', { partnerId: partner.id })
      const url = `${siteUrl()}/unterschrift/${token}`
      const phone = smsConfigured() ? toE164(job.customer_phone) : null
      after(async () => {
        await Promise.all([
          sendSignLink({ to: job.customer_email, name: job.customer_name, service: job.service_type, url }).catch((err) =>
            console.error('Sign link email failed', err),
          ),
          phone
            ? sendSms(phone, `KlarFix: Ihre Reinigung ist fertig. Bitte unterschreiben / يرجى التوقيع: ${url}`).catch((err) =>
                console.error('Sign link SMS failed', err),
              )
            : null,
        ])
      })
      return NextResponse.json({ ok: true, job: toJobView(updated), sms: !!phone })
    }

    if (action === 'sign') {
      const signature = parseSignature(body.signature)
      const checklist = parseChecklist(body.checklist)
      const signerName = typeof body.signerName === 'string' ? body.signerName.trim().slice(0, 100) : ''
      if (!checklist) return fail('Bitte alle Punkte der Checkliste bestätigen (Bad, Küche, Boden).', 400)
      if (!signerName) return fail('Bitte den Namen des Kunden eingeben.', 400)
      if (!signature) return fail('Bitte unterschreiben.', 400)

      const done = await completeJob(job, {
        signature,
        signerName,
        checklist,
        method: 'partner_device',
        ip: clientIp(request),
        userAgent: request.headers.get('user-agent')?.slice(0, 300) ?? null,
      })
      if (!done) return fail('Der Kunde hat bereits unterschrieben.', 409)
      after(() =>
        sendJobCompleted({
          to: job.customer_email,
          name: job.customer_name,
          service: job.service_type,
          durationSeconds: done.row.duration_seconds,
        }).catch((err) => console.error('Completion email failed', err)),
      )
      return NextResponse.json({ ok: true, job: toJobView(done.row), payout: await loadPayout(id) })
    }

    return fail('Ungültige Aktion.', 400)
  } catch (err) {
    console.error('Job verification failed:', err)
    return fail('Server-Fehler. Wurde job_verification.sql ausgeführt?', 500)
  }
}
