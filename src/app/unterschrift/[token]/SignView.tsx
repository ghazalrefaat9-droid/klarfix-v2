'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle2, XCircle } from 'lucide-react'
import { useLang } from '@/components/LanguageProvider'
import NoPhotoNotice from '@/components/NoPhotoNotice'
import SignatureForm, { type SignaturePayload } from '@/components/SignatureForm'
import { formatDuration, type JobView } from '@/lib/verificationRules'

type SignData = { service_type: string; place: string; customer_name: string | null; partner_name: string | null; job: JobView }

// Remote signature: the customer was not at home and signs the checklist on his own phone.
export default function SignView() {
  const { token } = useParams<{ token: string }>()
  const { t, lang } = useLang()
  const locale = lang === 'en' ? 'en-GB' : lang === 'ar' ? 'ar-DE' : 'de-DE'
  const [data, setData] = useState<SignData | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/sign/${encodeURIComponent(token)}`, { cache: 'no-store' }).catch(() => null)
    setData(res?.ok ? ((await res.json()) as SignData) : null)
    setLoading(false)
  }, [token])

  useEffect(() => {
    const init = async () => {
      await load()
    }
    init()
  }, [load])

  async function sign(payload: SignaturePayload) {
    setBusy(true)
    setError('')
    const res = await fetch(`/api/sign/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => null)
    setBusy(false)
    if (!res?.ok) {
      setError(t('Das hat leider nicht geklappt. Bitte erneut versuchen.', 'حدث خطأ. يرجى المحاولة مرة أخرى.', 'Something went wrong. Please try again.'))
      if (res?.status === 404 || res?.status === 409) await load()
      return
    }
    setDone(true)
  }

  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : '–')

  if (loading) return <main className="p-8 text-center text-primary/70">{t('Lade…', 'جارٍ التحميل…', 'Loading…')}</main>

  if (done) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-[#166534]" />
        <h1 className="mt-4 text-2xl font-bold">{t('Vielen Dank! Auftrag abgeschlossen.', 'شكراً لك! اكتمل الطلب.', 'Thank you! Job completed.')}</h1>
        <NoPhotoNotice className="mt-6 text-start" />
      </main>
    )
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <XCircle className="mx-auto h-12 w-12 text-primary/40" />
        <h1 className="mt-4 text-2xl font-bold">{t('Link nicht mehr gültig', 'الرابط لم يعد صالحاً', 'Link no longer valid')}</h1>
        <p className="mt-2 text-primary/75">
          {t(
            'Dieser Auftrag wurde bereits unterschrieben oder der Link ist abgelaufen.',
            'تم توقيع هذا الطلب مسبقاً أو انتهت صلاحية الرابط.',
            'This job has already been signed or the link has expired.',
          )}
        </p>
        <Link href="/" className="mt-6 inline-block rounded-full bg-primary px-6 py-3 font-semibold text-card hover:bg-primary-hover">
          {t('Zur Startseite', 'إلى الصفحة الرئيسية', 'Go to homepage')}
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <p className="text-sm font-medium uppercase tracking-wide text-primary/60">{t('Reinigung bestätigen', 'تأكيد التنظيف', 'Confirm cleaning')}</p>
      <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{data.service_type}</h1>
      <NoPhotoNotice className="mt-4" />

      <section className="mt-4 rounded-2xl bg-card p-5 text-sm shadow-sm">
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-primary/70">{t('Partner', 'الشريك', 'Partner')}</dt>
            <dd className="font-medium">{data.partner_name ?? '–'}</dd>
          </div>
          <div>
            <dt className="text-primary/70">{t('Ort', 'المكان', 'Location')}</dt>
            <dd className="font-medium">{data.place || '–'}</dd>
          </div>
          <div>
            <dt className="text-primary/70">{t('Partner ist da (GPS)', 'وصول الشريك (GPS)', 'Partner arrived (GPS)')}</dt>
            <dd className="font-medium">{time(data.job.arrived_at)}</dd>
          </div>
          <div>
            <dt className="text-primary/70">{t('Reinigung fertig', 'انتهاء التنظيف', 'Cleaning finished')}</dt>
            <dd className="font-medium">{time(data.job.finished_at)}</dd>
          </div>
          <div>
            <dt className="text-primary/70">{t('Dauer', 'المدة', 'Duration')}</dt>
            <dd className="font-mono font-medium">{data.job.duration_seconds !== null ? formatDuration(data.job.duration_seconds) : '–'}</dd>
          </div>
          <div>
            <dt className="text-primary/70">{t('Code', 'الرمز', 'Code')}</dt>
            <dd className="font-medium text-[#166534]">{t('bestätigt ✓', 'مؤكَّد ✓', 'confirmed ✓')}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-4 rounded-2xl bg-card p-5 shadow-sm">
        <SignatureForm defaultName={data.customer_name ?? ''} busy={busy} error={error} onSubmit={sign} />
      </section>
    </main>
  )
}
