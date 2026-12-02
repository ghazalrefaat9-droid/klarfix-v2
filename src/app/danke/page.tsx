'use client'

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { KeyRound } from 'lucide-react'
import { useLang } from '@/components/LanguageProvider'
import NoPhotoNotice from '@/components/NoPhotoNotice'
import { BOOKING_CODE_KEY } from '@/lib/verificationRules'

const noop = () => () => {}
const readCode = () => window.sessionStorage.getItem(BOOKING_CODE_KEY)

export default function DankePage() {
  const { t } = useLang()
  // Set by /buchen right before navigating here; stays for reloads in this tab.
  const code = useSyncExternalStore(noop, readCode, () => null)

  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-3xl text-primary">
        ✓
      </div>
      <h1 className="mt-6 text-3xl font-bold">{t('Vielen Dank!', 'شكراً لك!', 'Thank you!')}</h1>
      <p className="mt-3 text-primary/80">
        {t(
          'Ihre Anfrage ist eingegangen. Wir melden uns in Kürze mit Ihrem Angebot.',
          'تم استلام طلبك. سنتواصل معك قريباً مع عرض السعر.',
          'We have received your request. We will contact you shortly with your quote.',
        )}
      </p>

      {code && (
        <section className="mt-8 rounded-2xl bg-card p-6 text-start shadow-sm ring-1 ring-primary/10">
          <h2 className="flex items-center gap-2 font-semibold">
            <KeyRound className="h-5 w-5" /> {t('Ihr Abschluss-Code', 'رمز الإنهاء الخاص بك', 'Your completion code')}
          </h2>
          <p className="mt-3 text-center font-mono text-5xl font-bold tracking-[0.3em] text-primary">{code}</p>
          <p className="mt-3 text-sm text-primary/80">
            {t(
              'Bitte notieren Sie diesen Code. Geben Sie ihn NUR dem Partner, wenn die Reinigung fertig ist – ohne Code kein Abschluss. Sie erhalten ihn zusätzlich per E-Mail.',
              'يرجى حفظ هذا الرمز. أعطه للشريك فقط عند انتهاء التنظيف – لا يمكن الإنهاء بدون الرمز. ستصلك نسخة منه بالبريد الإلكتروني أيضاً.',
              'Please note this code. Give it ONLY to the partner once the cleaning is finished – no completion without the code. You will also receive it by email.',
            )}
          </p>
          <NoPhotoNotice className="mt-4" />
        </section>
      )}

      <Link
        href="/"
        className="mt-8 inline-block rounded-lg bg-primary px-6 py-3 font-semibold text-card hover:bg-primary-hover"
      >
        {t('Zurück zur Startseite', 'العودة إلى الصفحة الرئيسية', 'Back to home')}
      </Link>
    </main>
  )
}
