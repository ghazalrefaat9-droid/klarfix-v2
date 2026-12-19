'use client'

import Link from 'next/link'
import { useLang } from './LanguageProvider'

export default function Footer() {
  const { t } = useLang()

  return (
    <footer className="relative isolate kf-dark mt-16 bg-deep-green text-mint">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <p className="text-lg font-bold text-peach">KlarFix</p>
          <p className="mt-2 text-sm">
            {t(
              'Reinigungsservice in Stuttgart und Umgebung.',
              'خدمة تنظيف في شتوتغارت والمناطق المحيطة.',
              'Cleaning service in Stuttgart and surroundings.',
            )}
          </p>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold text-white">{t('Navigation', 'التنقل', 'Navigation')}</p>
          <ul className="space-y-1">
            <li>
              <Link
                href="/buchen"
                className="inline-block rounded-full bg-cta px-4 py-1.5 font-semibold text-white transition-colors hover:bg-cta-hover"
              >
                {t('Jetzt anfragen', 'اطلب الآن', 'Request now')}
              </Link>
            </li>
            <li>
              <Link href="/partner/werden" className="hover:text-peach">
                {t('Partner werden', 'كن شريكاً', 'Become a partner')}
              </Link>
            </li>
            <li>
              <Link href="/partner/login" className="hover:text-peach">
                {t('Partner-Login', 'دخول الشركاء', 'Partner login')}
              </Link>
            </li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold text-white">{t('Rechtliches', 'قانوني', 'Legal')}</p>
          <ul className="space-y-1">
            <li>
              <span>{t('Impressum', 'بيانات الشركة', 'Imprint')}</span>
            </li>
            <li>
              <span>{t('Datenschutz', 'سياسة الخصوصية', 'Privacy policy')}</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-mint/15 py-4 text-center text-xs text-mint">
        © KlarFix
      </div>
    </footer>
  )
}
