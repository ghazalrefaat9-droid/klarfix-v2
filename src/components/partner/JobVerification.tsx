'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, KeyRound, Loader2, Mail, MapPin, PenLine, RefreshCw, Timer } from 'lucide-react'
import { callApi } from '@/lib/apiClient'
import { useLang } from '@/components/LanguageProvider'
import NoPhotoNotice from '@/components/NoPhotoNotice'
import SignatureForm, { type SignaturePayload } from '@/components/SignatureForm'
import { MAX_ARRIVAL_DISTANCE_M, formatDuration, jobPhase, type JobView, type Payout } from '@/lib/verificationRules'

type Result = { job?: JobView; payout?: Payout | null; distance?: number; attemptsLeft?: number; lockedUntil?: string; reason?: string }

// Ich bin da (GPS) -> Timer -> Reinigung fertig -> Kunden-Code -> Unterschrift (vor Ort oder per Link) -> Abgeschlossen.
export default function JobVerification({
  requestId,
  job,
  payout,
  customerName,
  locale,
  onChanged,
}: {
  requestId: string
  job: JobView | null
  payout: Payout | null
  customerName: string | null
  locale: string
  onChanged: () => Promise<void> | void
}) {
  const { t } = useLang()
  const phase = jobPhase(job)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [signMode, setSignMode] = useState<'choose' | 'here'>('choose')
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (phase !== 'running') return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [phase])

  // Waiting for the remote signature: check every 15 s whether the customer signed.
  useEffect(() => {
    if (phase !== 'awaiting_signature' || !job?.sign_link_sent_at) return
    const timer = setInterval(() => void onChanged(), 15000)
    return () => clearInterval(timer)
  }, [phase, job?.sign_link_sent_at, onChanged])

  async function send(body: Record<string, unknown>) {
    setBusy(true)
    setError('')
    const res = await callApi<Result>('partner', `/api/partner/requests/${requestId}/verification`, 'POST', body)
    setBusy(false)
    if (!res.ok) {
      setError(errorText(res.status, res.data))
      if (res.status === 409) await onChanged()
      return false
    }
    await onChanged()
    return true
  }

  function errorText(status: number, data: (Result & { error?: string }) | null) {
    if (data?.reason === 'too_far' && typeof data.distance === 'number') {
      return t(
        `Abgelehnt: Sie sind ${data.distance} m von der Kundenadresse entfernt (max. ${MAX_ARRIVAL_DISTANCE_M} m).`,
        `مرفوض: أنت على بعد ${data.distance} م من عنوان العميل (الحد الأقصى ${MAX_ARRIVAL_DISTANCE_M} م).`,
        `Rejected: you are ${data.distance} m away from the customer address (max. ${MAX_ARRIVAL_DISTANCE_M} m).`,
      )
    }
    if (data?.reason === 'address_not_found') {
      return t(
        'Die Kundenadresse konnte nicht geortet werden. Bitte KlarFix kontaktieren.',
        'تعذّر تحديد موقع عنوان العميل. يرجى التواصل مع KlarFix.',
        'The customer address could not be located. Please contact KlarFix.',
      )
    }
    if (typeof data?.attemptsLeft === 'number') {
      return t(`Falscher Code. Noch ${data.attemptsLeft} Versuche.`, `رمز خاطئ. المحاولات المتبقية: ${data.attemptsLeft}.`, `Wrong code. ${data.attemptsLeft} attempts left.`)
    }
    if (status === 429 && data?.lockedUntil) {
      const until = new Date(data.lockedUntil).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      return t(`Zu viele falsche Versuche. Gesperrt bis ${until}.`, `محاولات خاطئة كثيرة. محظور حتى ${until}.`, `Too many wrong attempts. Locked until ${until}.`)
    }
    return data?.error ?? t('Das hat nicht geklappt. Bitte erneut versuchen.', 'حدث خطأ. يرجى المحاولة مرة أخرى.', 'Something went wrong. Please try again.')
  }

  function arrive() {
    if (!('geolocation' in navigator)) {
      setError(t('Dieses Gerät unterstützt kein GPS.', 'هذا الجهاز لا يدعم GPS.', 'This device does not support GPS.'))
      return
    }
    setBusy(true)
    setError('')
    navigator.geolocation.getCurrentPosition(
      (pos) => void send({ action: 'arrive', lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => {
        setBusy(false)
        setError(
          err.code === err.PERMISSION_DENIED
            ? t(
                'Standortfreigabe verweigert. Bitte in den Browser-Einstellungen erlauben.',
                'تم رفض الوصول إلى الموقع. يرجى السماح به في إعدادات المتصفح.',
                'Location access denied. Please allow it in your browser settings.',
              )
            : t('GPS-Position konnte nicht ermittelt werden. Bitte erneut versuchen.', 'تعذّر تحديد موقع GPS. حاول مرة أخرى.', 'GPS position could not be determined. Please try again.'),
        )
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    )
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{4}$/.test(code)) {
      setError(t('Bitte den 4-stelligen Code eingeben.', 'يرجى إدخال الرمز المكوّن من 4 أرقام.', 'Please enter the 4-digit code.'))
      return
    }
    if (await send({ action: 'code', code })) setCode('')
  }

  const sign = (p: SignaturePayload) => void send({ action: 'sign', ...p })
  const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '–')
  const euro = (v: number | null) => (v === null ? '–' : new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(v))
  const elapsed = job?.arrived_at ? (job.finished_at ? (job.duration_seconds ?? 0) : (now - new Date(job.arrived_at).getTime()) / 1000) : 0

  const steps = [
    { key: 'gps', icon: MapPin, label: t('GPS', 'GPS', 'GPS'), done: phase !== 'not_started' },
    { key: 'timer', icon: Timer, label: t('Timer', 'المؤقت', 'Timer'), done: !!job?.finished_at },
    { key: 'code', icon: KeyRound, label: t('Code', 'الرمز', 'Code'), done: !!job?.code_verified_at },
    { key: 'sign', icon: PenLine, label: t('Unterschrift', 'التوقيع', 'Signature'), done: !!job?.signed_at },
  ]

  return (
    <section className="mt-5 space-y-4 border-t border-primary/10 pt-5">
      <h3 className="text-base font-bold">{t('Auftrag verifizieren', 'التحقق من الطلب', 'Verify job')}</h3>
      <NoPhotoNotice />

      <ol className="grid grid-cols-4 gap-2 text-center text-[11px] font-semibold">
        {steps.map((s) => (
          <li key={s.key} className={`rounded-lg px-1 py-2 ${s.done ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-primary/5 text-primary/60'}`}>
            <s.icon className="mx-auto mb-1 h-4 w-4" aria-hidden="true" />
            {s.label} {s.done ? '✓' : ''}
          </li>
        ))}
      </ol>

      {phase !== 'not_started' && (
        <div className="rounded-xl bg-primary/5 p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary/60">{t('Arbeitszeit', 'مدة العمل', 'Working time')}</p>
          <p className="font-mono text-3xl font-bold tabular-nums">{formatDuration(elapsed)}</p>
          <p className="mt-1 text-xs text-primary/70">
            {t('Start', 'البداية', 'Start')}: {fmtTime(job?.arrived_at ?? null)}
            {job?.finished_at ? ` · ${t('Ende', 'النهاية', 'End')}: ${fmtTime(job.finished_at)}` : ''}
            {job?.arrival_distance_m !== null && job?.arrival_distance_m !== undefined ? ` · GPS ${Math.round(job.arrival_distance_m)} m` : ''}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {phase === 'not_started' && (
        <>
          <button
            type="button"
            onClick={arrive}
            disabled={busy}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-lg font-semibold text-card hover:bg-primary-hover disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <MapPin className="h-5 w-5" />}
            {t('Ich bin da', 'أنا هنا', "I'm here")}
          </button>
          <p className="text-xs text-primary/70">
            {t(
              `Ihr GPS-Standort wird geprüft (max. ${MAX_ARRIVAL_DISTANCE_M} m zur Kundenadresse). Danach startet der Timer und der Kunde erhält „Der Partner ist da“.`,
              `سيتم التحقق من موقعك عبر GPS (حد أقصى ${MAX_ARRIVAL_DISTANCE_M} م من عنوان العميل). بعدها يبدأ المؤقت ويتلقى العميل „الشريك وصل“.`,
              `Your GPS location is checked (max. ${MAX_ARRIVAL_DISTANCE_M} m from the customer address). Then the timer starts and the customer is told "The partner is here".`,
            )}
          </p>
        </>
      )}

      {phase === 'running' &&
        (confirmFinish ? (
          <div className="rounded-xl border border-primary/20 p-4 text-sm">
            <p>{t('Reinigung wirklich fertig? Der Timer wird gestoppt.', 'هل انتهى التنظيف فعلاً؟ سيتم إيقاف المؤقت.', 'Is the cleaning really finished? The timer will stop.')}</p>
            <div className="mt-3 flex gap-3">
              <button type="button" onClick={() => setConfirmFinish(false)} className="min-h-[44px] flex-1 rounded-lg border border-primary/30 font-medium">
                {t('Zurück', 'رجوع', 'Back')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (await send({ action: 'finish' })) setConfirmFinish(false)
                }}
                className="min-h-[44px] flex-1 rounded-lg bg-primary font-semibold text-card disabled:opacity-50"
              >
                {t('Ja, fertig', 'نعم، انتهى', 'Yes, finished')}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmFinish(true)}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-lg font-semibold text-card hover:bg-primary-hover"
          >
            <CheckCircle2 className="h-5 w-5" /> {t('Reinigung fertig', 'انتهى التنظيف', 'Cleaning finished')}
          </button>
        ))}

      {phase === 'awaiting_code' && (
        <form onSubmit={submitCode} className="space-y-3">
          <label className="block text-sm font-medium">
            {t('4-stelliger Code vom Kunden', 'الرمز المكوّن من 4 أرقام من العميل', '4-digit code from the customer')} *
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{4}"
              maxLength={4}
              placeholder="••••"
              className="mt-1 min-h-[52px] w-full rounded-lg border border-primary/20 bg-[#FFFFFF] px-3 text-center font-mono text-3xl tracking-[0.5em]"
            />
          </label>
          <p className="text-xs text-primary/70">
            {t(
              'Nur der Kunde hat diesen Code bei der Buchung erhalten. Ohne Code kein Abschluss.',
              'العميل وحده حصل على هذا الرمز عند الحجز. لا يمكن الإنهاء بدون الرمز.',
              'Only the customer received this code when booking. No completion without the code.',
            )}
          </p>
          <button
            type="submit"
            disabled={busy || code.length !== 4}
            className="min-h-[48px] w-full rounded-lg bg-primary px-5 font-semibold text-card hover:bg-primary-hover disabled:opacity-50"
          >
            {t('Code prüfen', 'تحقق من الرمز', 'Check code')}
          </button>
        </form>
      )}

      {phase === 'awaiting_signature' &&
        (signMode === 'here' ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold">
              {t('Kunde unterschreibt auf diesem Gerät', 'العميل يوقّع على هذا الجهاز', 'Customer signs on this device')}
            </p>
            <SignatureForm defaultName={customerName ?? ''} busy={busy} onSubmit={sign} />
            <button type="button" onClick={() => setSignMode('choose')} className="w-full text-sm text-primary/70 underline">
              {t('Zurück', 'رجوع', 'Back')}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-semibold">{t('Code bestätigt ✓ Jetzt unterschreibt der Kunde:', 'تم تأكيد الرمز ✓ الآن يوقّع العميل:', 'Code confirmed ✓ Now the customer signs:')}</p>
            <button
              type="button"
              onClick={() => setSignMode('here')}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 font-semibold text-card hover:bg-primary-hover"
            >
              <PenLine className="h-4 w-4" /> {t('Kunde ist da – hier unterschreiben', 'العميل موجود – وقّع هنا', 'Customer is here – sign here')}
            </button>
            <button
              type="button"
              onClick={() => void send({ action: 'send-sign-link' })}
              disabled={busy}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-primary/30 px-5 font-semibold text-primary hover:bg-primary/5 disabled:opacity-50"
            >
              <Mail className="h-4 w-4" />
              {job?.sign_link_sent_at
                ? t('Link erneut senden', 'إعادة إرسال الرابط', 'Send link again')
                : t('Kunde nicht da – Link per SMS / E-Mail senden', 'العميل غير موجود – إرسال الرابط عبر SMS / البريد', 'Customer not here – send link by SMS / email')}
            </button>
            {job?.sign_link_sent_at && (
              <p className="flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-sm text-primary/80">
                <RefreshCw className="h-4 w-4 shrink-0" />
                {t(
                  `Link per SMS / E-Mail gesendet um ${fmtTime(job.sign_link_sent_at)}. Warten auf Unterschrift des Kunden…`,
                  `تم إرسال الرابط عبر SMS / البريد في ${fmtTime(job.sign_link_sent_at)}. بانتظار توقيع العميل…`,
                  `Link sent by SMS / email at ${fmtTime(job.sign_link_sent_at)}. Waiting for the customer's signature…`,
                )}
              </p>
            )}
          </div>
        ))}

      {phase === 'completed' && (
        <div className="rounded-xl bg-[#DCFCE7] p-4 text-sm text-[#166534]">
          <p className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-5 w-5" /> {t('Abgeschlossen', 'مكتمل', 'Completed')}
          </p>
          <p className="mt-1">
            {t('Unterschrieben', 'تم التوقيع', 'Signed')}: {job?.signed_at ? new Date(job.signed_at).toLocaleString(locale) : '–'} (
            {job?.signature_method === 'customer_link' ? t('per Link', 'عبر الرابط', 'via link') : t('vor Ort', 'في الموقع', 'on site')})
          </p>
          {payout && <PayoutBox payout={payout} euro={euro} />}
        </div>
      )}
    </section>
  )
}

export function PayoutBox({ payout, euro }: { payout: Payout; euro: (v: number | null) => string }) {
  const { t } = useLang()
  return (
    <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#FFFFFF]/70 p-3 text-center">
      <div>
        <dt className="text-[11px]">{t('Brutto', 'الإجمالي', 'Gross')}</dt>
        <dd className="font-semibold">{euro(payout.gross_amount)}</dd>
      </div>
      <div>
        <dt className="text-[11px]">
          {t('Provision', 'العمولة', 'Commission')} ({payout.commission_percent}%)
        </dt>
        <dd className="font-semibold">−{euro(payout.commission_amount)}</dd>
      </div>
      <div>
        <dt className="text-[11px]">{t('Netto', 'الصافي', 'Net')}</dt>
        <dd className="font-bold">{euro(payout.net_amount)}</dd>
      </div>
      <div className="col-span-3 text-xs font-semibold">
        <dt className="sr-only">{t('Status', 'الحالة', 'Status')}</dt>
        <dd>
          {payout.status === 'price_missing'
            ? t('Preis fehlt – KlarFix prüft die Auszahlung', 'السعر مفقود – تراجع KlarFix الدفعة', 'Price missing – KlarFix reviews the payout')
            : payout.status === 'paid'
              ? t('Ausgezahlt', 'تم الدفع', 'Paid out')
              : t('Zahlung freigegeben', 'تم الإفراج عن الدفعة', 'Payment released')}
        </dd>
      </div>
    </dl>
  )
}
