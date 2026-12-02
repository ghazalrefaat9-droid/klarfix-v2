'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, KeyRound, MapPin, PenLine, Timer } from 'lucide-react'
import { useLang } from '@/components/LanguageProvider'
import NoPhotoNotice from '@/components/NoPhotoNotice'
import { formatDuration, jobPhase, type JobView } from '@/lib/verificationRules'

// Customer view of the verification on the offer page: "Der Partner ist da", live timer, code and signature state.
export default function CustomerJobStatus({ job, locale, onRefresh }: { job: JobView | null; locale: string; onRefresh: () => void }) {
  const { t } = useLang()
  const phase = jobPhase(job)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (phase !== 'running') return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [phase])

  // Live updates until the job is completed.
  useEffect(() => {
    if (phase === 'completed') return
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') onRefresh()
    }, 30000)
    return () => clearInterval(timer)
  }, [phase, onRefresh])

  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '–')
  const elapsed = job?.arrived_at ? (job.finished_at ? (job.duration_seconds ?? 0) : (now - new Date(job.arrived_at).getTime()) / 1000) : 0

  return (
    <section className="mt-4 space-y-3 rounded-2xl bg-card p-5 text-sm shadow-sm">
      <h2 className="font-semibold">{t('Auftragsstatus', 'حالة الطلب', 'Job status')}</h2>
      <NoPhotoNotice />

      {phase === 'not_started' ? (
        <p className="text-primary/80">
          {t(
            'Sobald der Partner bei Ihnen ist und per GPS eincheckt, sehen Sie hier „Der Partner ist da“. Halten Sie Ihren 4-stelligen Code bereit – geben Sie ihn erst nach der Reinigung weiter.',
            'عند وصول الشريك وتسجيل حضوره عبر GPS ستظهر هنا رسالة „الشريك وصل“. احتفظ برمزك المكوّن من 4 أرقام – أعطه فقط بعد انتهاء التنظيف.',
            'As soon as the partner arrives and checks in via GPS, you will see "The partner is here". Keep your 4-digit code ready – only hand it over after the cleaning.',
          )}
        </p>
      ) : (
        <>
          <p className="flex items-center gap-2 rounded-lg bg-[#DCFCE7] px-3 py-2 font-semibold text-[#166534]">
            <MapPin className="h-4 w-4" /> {t('Der Partner ist da', 'الشريك وصل', 'The partner is here')} · {time(job?.arrived_at ?? null)}
          </p>
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary/60">
              <Timer className="me-1 inline h-3.5 w-3.5" />
              {phase === 'running' ? t('Reinigung läuft', 'التنظيف جارٍ', 'Cleaning in progress') : t('Dauer', 'المدة', 'Duration')}
            </p>
            <p className="font-mono text-3xl font-bold tabular-nums">{formatDuration(elapsed)}</p>
          </div>
          <ul className="space-y-1.5">
            <li className={job?.finished_at ? 'text-[#166534]' : 'text-primary/50'}>
              <CheckCircle2 className="me-1.5 inline h-4 w-4" />
              {t('Reinigung fertig', 'انتهى التنظيف', 'Cleaning finished')} {job?.finished_at ? `· ${time(job.finished_at)}` : ''}
            </li>
            <li className={job?.code_verified_at ? 'text-[#166534]' : 'text-primary/50'}>
              <KeyRound className="me-1.5 inline h-4 w-4" />
              {t('Ihr Code bestätigt', 'تم تأكيد رمزك', 'Your code confirmed')}
            </li>
            <li className={job?.signed_at ? 'text-[#166534]' : 'text-primary/50'}>
              <PenLine className="me-1.5 inline h-4 w-4" />
              {t('Unterschrieben (Bad ✓ Küche ✓ Boden ✓)', 'تم التوقيع (الحمام ✓ المطبخ ✓ الأرضية ✓)', 'Signed (Bathroom ✓ Kitchen ✓ Floor ✓)')}
            </li>
          </ul>
          {phase === 'awaiting_signature' && job?.sign_link_sent_at && (
            <p className="rounded-lg bg-primary/5 px-3 py-2 text-primary/80">
              {t(
                'Bitte unterschreiben Sie über den Link, den Sie per SMS / E-Mail erhalten haben.',
                'يرجى التوقيع عبر الرابط الذي وصلك عبر SMS / البريد الإلكتروني.',
                'Please sign via the link you received by SMS / email.',
              )}
            </p>
          )}
          {phase === 'completed' && (
            <p className="flex items-center gap-2 font-semibold text-[#166534]">
              <CheckCircle2 className="h-5 w-5" /> {t('Abgeschlossen', 'مكتمل', 'Completed')}
            </p>
          )}
        </>
      )}
    </section>
  )
}
