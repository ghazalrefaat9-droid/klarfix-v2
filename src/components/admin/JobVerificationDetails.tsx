'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { callApi } from '@/lib/apiClient'
import NoPhotoNotice from '@/components/NoPhotoNotice'
import { CHECKLIST, formatDuration, type Checklist, type Payout } from '@/lib/verificationRules'

type Verification = {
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
  signature_method: 'partner_device' | 'customer_link' | null
  signed_at: string | null
  signature_ip: string | null
  checklist: Checklist | null
  sign_link_sent_at: string | null
}

type JobEvent = { event: string; distance_m: number | null; accuracy_m: number | null; details: Record<string, unknown> | null; created_at: string }

const EVENT_LABELS: Record<string, string> = {
  arrival_rejected: 'GPS abgelehnt / رفض GPS',
  arrived: 'Ich bin da / أنا هنا',
  finished: 'Reinigung fertig / انتهى التنظيف',
  code_failed: 'Falscher Code / رمز خاطئ',
  code_locked: 'Code gesperrt / الرمز محظور',
  code_verified: 'Code bestätigt / تم تأكيد الرمز',
  sign_link_sent: 'Unterschrift-Link gesendet / تم إرسال رابط التوقيع',
  signed: 'Unterschrieben / تم التوقيع',
  payout_released: 'Zahlung freigegeben / تم الإفراج عن الدفعة',
}

const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('de-DE') : '–')
const euro = (v: number | null) => (v === null ? '–' : new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(v))
const mapLink = (lat: number | null, lng: number | null) =>
  lat !== null && lng !== null ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}` : null

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[12px] text-deep-green/75">{label}</dt>
      <dd className="break-words text-sm font-medium text-deep-green">{children}</dd>
    </div>
  )
}

// Admin view of the photo-free proof for one job (GPS + timer + code + signature) – stored for DSGVO.
export default function JobVerificationDetails({ requestId }: { requestId: string }) {
  const [data, setData] = useState<{ verification: Verification | null; events: JobEvent[]; payout: Payout | null } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const res = await callApi<{ verification: Verification | null; events: JobEvent[]; payout: Payout | null }>(
        'admin',
        `/api/admin/requests/${requestId}/verification`,
      )
      if (res.ok && res.data) setData(res.data)
      else setError(res.data?.error ?? 'Verifizierung konnte nicht geladen werden.')
    }
    load()
  }, [requestId])

  if (error) return <p className="text-sm text-danger">{error}</p>
  if (!data) return <p className="text-sm text-deep-green/75">Lade…</p>
  const v = data.verification

  return (
    <div className="space-y-4">
      <NoPhotoNotice />
      {!v ? (
        <p className="text-sm text-deep-green/75">Noch kein Abschluss-Code / لا يوجد رمز بعد (wird spätestens bei „Ich bin da“ erstellt und an den Kunden gesendet).</p>
      ) : (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Row label="Kunden-Code / رمز العميل">
              <span className="font-mono tracking-widest">{v.completion_code}</span>
              {v.code_verified_at ? ` · bestätigt ${dt(v.code_verified_at)}` : v.code_locked_until ? ` · gesperrt bis ${dt(v.code_locked_until)}` : ''}
            </Row>
            <Row label="Ich bin da (GPS) / أنا هنا">
              {dt(v.arrived_at)}
              {v.arrival_distance_m !== null && ` · ${Math.round(v.arrival_distance_m)} m`}
              {v.arrival_accuracy_m !== null && ` (±${Math.round(v.arrival_accuracy_m)} m)`}
            </Row>
            <Row label="GPS Partner / موقع الشريك">
              {mapLink(v.arrival_lat, v.arrival_lng) ? (
                <a href={mapLink(v.arrival_lat, v.arrival_lng)!} target="_blank" rel="noopener noreferrer" className="underline">
                  {v.arrival_lat?.toFixed(5)}, {v.arrival_lng?.toFixed(5)}
                </a>
              ) : (
                '–'
              )}
            </Row>
            <Row label="GPS Kundenadresse / موقع العميل">
              {v.target_lat !== null && v.target_lng !== null ? `${v.target_lat.toFixed(5)}, ${v.target_lng.toFixed(5)}` : '–'}
            </Row>
            <Row label="Reinigung fertig / انتهى التنظيف">{dt(v.finished_at)}</Row>
            <Row label="Timer / المؤقت">{v.duration_seconds !== null ? formatDuration(v.duration_seconds) : '–'}</Row>
            <Row label="Unterschrift / التوقيع">
              {v.signed_at ? `${dt(v.signed_at)} · ${v.signer_name ?? '–'} · ${v.signature_method === 'customer_link' ? 'per Link' : 'vor Ort (Partner-Handy)'}` : '–'}
            </Row>
            <Row label="Checkliste / قائمة التحقق">
              {v.checklist ? CHECKLIST.map((c) => `${c.de} ${v.checklist?.[c.key] ? '✓' : '✗'}`).join(' · ') : '–'}
            </Row>
            {v.sign_link_sent_at && <Row label="Unterschrift-Link gesendet">{dt(v.sign_link_sent_at)}</Row>}
            {v.signature_ip && <Row label="IP (Unterschrift)">{v.signature_ip}</Row>}
          </dl>
          {v.signature_data && (
            // eslint-disable-next-line @next/next/no-img-element -- data URL of the stored signature
            <img src={v.signature_data} alt="Unterschrift des Kunden" className="h-28 w-full rounded-lg border border-deep-green/10 bg-white object-contain" />
          )}
        </>
      )}

      {data.payout && (
        <dl className="grid grid-cols-2 gap-3 rounded-[12px] bg-success-soft p-3 sm:grid-cols-4">
          <Row label="Brutto / الإجمالي">{euro(data.payout.gross_amount)}</Row>
          <Row label={`Provision ${data.payout.commission_percent}%`}>{euro(data.payout.commission_amount)}</Row>
          <Row label="Netto / الصافي">{euro(data.payout.net_amount)}</Row>
          <Row label="Status">{data.payout.status === 'price_missing' ? 'Preis fehlt' : data.payout.status === 'paid' ? 'Ausgezahlt' : 'Freigegeben'}</Row>
        </dl>
      )}

      {data.events.length > 0 && (
        <div>
          <h4 className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-deep-green/75">Protokoll / السجل</h4>
          <ul className="space-y-1 text-[13px] text-deep-green">
            {data.events.map((e, i) => (
              <li key={i} className="flex flex-wrap gap-x-2">
                <span className="text-deep-green/75">{dt(e.created_at)}</span>
                <span className="font-medium">{EVENT_LABELS[e.event] ?? e.event}</span>
                {e.distance_m !== null && <span>{Math.round(e.distance_m)} m</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
