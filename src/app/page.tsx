'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useState } from 'react'
import { ArrowRight, CalendarCheck, CalendarX, Check, FileText, ReceiptEuro, Send, ShieldCheck } from 'lucide-react'
import { useLang } from '@/components/LanguageProvider'
import AlleReinigungsartenCompact from '@/components/AlleReinigungsartenCompact'
import { BRAND } from '@/lib/brand'

// "So funktioniert es": white cards with teal step icons on the sand section.
const STEPS = [
  {
    icon: Send,
    de: 'Anfrage senden',
    ar: 'أرسل طلبك',
    en: 'Send your request',
    subDe: 'In 2 Minuten · ohne Anmeldung',
    subAr: 'في دقيقتين · بدون تسجيل',
    subEn: 'In 2 minutes · no sign-up',
  },
  {
    icon: FileText,
    de: 'Angebot erhalten',
    ar: 'احصل على عرض السعر',
    en: 'Receive your quote',
    subDe: 'Erhalte dein persönliches Angebot',
    subAr: 'احصل على عرضك الخاص',
    subEn: 'Get your personal offer',
  },
  {
    icon: CalendarCheck,
    de: 'Termin bestätigen',
    ar: 'أكّد الموعد',
    en: 'Confirm the appointment',
    subDe: 'Entspannt zurücklehnen – wir putzen!',
    subAr: 'استرخِ – نحن نتولى التنظيف!',
    subEn: 'Sit back and relax – we clean!',
  },
]

// "Warum KlarFix?" – teal icons on mint circles, like the service icons.
const TRUST = [
  {
    icon: ShieldCheck,
    hl: false,
    de: 'Geprüfte Partner',
    ar: 'شركاء معتمدون',
    en: 'Vetted partners',
    subDe: 'Nur Partner mit Nachweis & Erfahrung',
    subAr: 'فقط شركاء لديهم إثباتات وخبرة',
    subEn: 'Only partners with credentials & experience',
  },
  {
    icon: ReceiptEuro,
    hl: true,
    de: 'Festpreis ohne Überraschungen',
    ar: 'سعر ثابت بدون مفاجآت',
    en: 'Fixed price, no surprises',
    subDe: 'Der Preis, den du siehst, ist der Preis, den du zahlst',
    subAr: 'السعر الذي تراه هو السعر الذي تدفعه',
    subEn: 'The price you see is the price you pay',
  },
  {
    icon: CalendarX,
    hl: true,
    de: 'Kostenlos stornieren per E-Mail bis 24h vorher',
    ar: 'إلغاء مجاني عبر الإيميل حتى قبل 24 ساعة',
    en: 'Free cancellation by e-mail up to 24h before',
    subDe: 'Bis 24h vorher, ohne Fragen',
    subAr: 'حتى 24 ساعة قبل الموعد، دون أي أسئلة',
    subEn: 'Up to 24h before, no questions asked',
  },
]

// Small trust card under the hero button.
const HERO_POINTS = [
  { de: '24h Antwort', ar: 'رد خلال 24 ساعة', en: 'Reply within 24h' },
  { de: 'Geprüfte Partner', ar: 'شركاء معتمدون', en: 'Vetted partners' },
  { de: 'Ohne Anmeldung', ar: 'بدون تسجيل', en: 'No sign-up' },
]

// Pointed down-chevron (M0 0 L10 10 L20 0): miter tip, round arm ends, stroke stays 1.6px at any size.
function PointedChevron({ width, height, className }: { width: number; height: number; className?: string }) {
  return (
    <svg width={width} height={height} viewBox="-2 -2 24 14" preserveAspectRatio="none" className={`text-teal ${className ?? ''}`} fill="none">
      <path
        d="M 0 0 L 10 10 L 20 0"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinejoin="miter"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

export default function HomePage() {
  const { t } = useLang()
  const heroTitle = t('Saubere Räume. Klare Preise.', 'مساحات نظيفة. أسعار واضحة.', 'Clean spaces. Clear prices.')
  const split = heroTitle.indexOf('. ')
  const heroA = split === -1 ? heroTitle : heroTitle.slice(0, split + 1)
  const heroB = split === -1 ? '' : heroTitle.slice(split + 2)

  // Hide the scroll cue for good once the visitor has scrolled down.
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    if (scrolled) return
    const onScroll = () => {
      if (window.scrollY > 10) setScrolled(true)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [scrolled])

  return (
    <main>
      <section className="relative isolate flex min-h-[calc(100dvh-69px)] flex-col justify-center bg-mint px-4 pb-16 pt-3 text-deep-green md:block md:min-h-0 md:pb-10 md:pt-10">
        <div className="mx-auto grid max-w-6xl items-center gap-4 md:grid-cols-2 md:gap-12">
          <div className="text-center md:text-start">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-teal">
              {t('Reinigung in Stuttgart', 'تنظيف في شتوتغارت', 'Cleaning in Stuttgart')}
            </p>
            <h1 className="text-[38px] font-bold leading-[1.08] tracking-tight text-deep-green md:text-5xl lg:text-6xl">
              {heroA}{' '}
              {heroB && (
                <span className="kf-price-accent rounded-[6px] px-2 py-0">
                  {heroB.endsWith('.') ? (
                    <>
                      {heroB.slice(0, -1)}
                      <span className="text-cta">.</span>
                    </>
                  ) : (
                    heroB
                  )}
                </span>
              )}
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-snug text-deep-green md:mx-0 md:text-lg">
              {t(
                'Wohnung, Büro, Fenster oder Grundreinigung – geprüfte Partner, faire Preise, schnelle Antwort.',
                'شقق ومكاتب ونوافذ وتنظيف شامل – شركاء معتمدون وأسعار عادلة ورد سريع.',
                'Apartment, office, windows or deep cleaning – vetted partners, fair prices, fast replies.',
              )}
            </p>
            <div className="mt-4 flex flex-col items-center gap-3 md:items-start">
              <Link
                href="/buchen"
                style={{ color: BRAND.white }}
                className="relative z-10 inline-flex items-center justify-center rounded-full bg-cta px-8 py-3 text-center text-base font-bold shadow-[0_6px_16px_color-mix(in_srgb,var(--color-deep-green)_25%,transparent)] transition-colors hover:bg-cta-hover"
              >
                {t('Jetzt anfragen', 'اطلب الآن', 'Request now')}
              </Link>
              <ul className="grid w-full grid-cols-3 gap-1 rounded-2xl bg-white p-[10px] text-[11px] font-medium text-deep-green shadow-sm md:max-w-md">
                {HERO_POINTS.map((p) => (
                  <li key={p.de} className="flex items-center justify-center gap-1 leading-tight">
                    <Check className="h-3.5 w-3.5 shrink-0 text-teal" strokeWidth={3} aria-hidden="true" />
                    {t(p.de, p.ar, p.en)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-xl md:max-w-none">
            <Image
              src="/hero-wohnzimmer-v2.webp"
              alt={t('Lächelnde Reinigungskraft bei der Arbeit', 'عاملة تنظيف مبتسمة أثناء العمل', 'Smiling cleaner at work')}
              width={1456}
              height={768}
              preload
              sizes="(min-width: 768px) 50vw, 100vw"
              className="h-[220px] w-full rounded-3xl object-cover md:h-auto"
            />
          </div>
        </div>
        <a
          href="#leistungen"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('leistungen')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
          aria-label={t('Scrollen zum Mehr', 'مرّر للمزيد', 'Scroll for more')}
          className={`kf-scroll-cue mx-auto mt-3 flex w-fit items-center justify-center p-5${scrolled ? ' scrolled' : ''}`}
          aria-hidden={scrolled || undefined}
          tabIndex={scrolled ? -1 : undefined}
        >
          <span className="kf-scroll-arrows flex flex-col items-center gap-1" aria-hidden="true">
            <PointedChevron width={14} height={10} className="opacity-55" />
            <PointedChevron width={24} height={14} className="opacity-85" />
          </span>
        </a>
      </section>

      <AlleReinigungsartenCompact />

      <div className="relative isolate bg-sand">
      <section className="mx-auto max-w-2xl px-4 py-[74px]">
        <h2 className="text-center text-3xl font-bold text-deep-green">
          {t('So funktioniert es', 'كيف تعمل الخدمة', 'How it works')}
        </h2>
        <ol className="mt-10 space-y-4">
          {STEPS.map((step) => {
            const Icon = step.icon
            return (
              <li
                key={step.de}
                className="flex items-center justify-between gap-4 rounded-[20px] bg-white p-5 text-deep-green shadow-sm sm:p-6"
              >
                <div className="min-w-0">
                  <h3 className="text-lg font-bold sm:text-xl">{t(step.de, step.ar, step.en)}</h3>
                  <p className="mt-1 text-sm text-deep-green sm:text-base">{t(step.subDe, step.subAr, step.subEn)}</p>
                </div>
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-mint text-teal sm:h-16 sm:w-16">
                  <Icon className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true" />
                </span>
              </li>
            )
          })}
        </ol>
        <div className="mt-8 text-center">
          <Link
            href="/buchen"
            className="inline-flex items-center gap-2 rounded-full bg-cta px-11 py-[1.1rem] text-xl font-bold text-white shadow-[0_6px_16px_color-mix(in_srgb,var(--color-deep-green)_25%,transparent)] transition-colors hover:bg-cta-hover md:text-lg"
          >
            {t('Jetzt anfragen', 'اطلب الآن', 'Request now')}
            <ArrowRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      </section>
      </div>

      <section className="relative isolate bg-white px-4 pb-[66px]       pt-[58px]">        <div className="mx-auto max-w-5xl">
            <h2 className="text-center text-3xl font-bold text-deep-green">
            {t('Warum KlarFix?', 'لماذا KlarFix؟', 'Why KlarFix?')}
          </h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-3">
            {TRUST.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.de} className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-[0_2px_8px_color-mix(in_srgb,var(--color-deep-green)_6%,transparent)] sm:flex-col sm:text-center">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mint text-teal">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    {(() => {
                      const title = t(item.de, item.ar, item.en)
                      const sp = title.indexOf(' ')
                      return (
                        <p className="font-bold text-deep-green">
                          {item.hl && sp > 0 ? (
                            <>
                              <span className="text-teal">{title.slice(0, sp)}</span>
                              {title.slice(sp)}
                            </>
                          ) : (
                            title
                          )}
                        </p>
                      )
                    })()}
                    <p className="mt-1 text-sm text-deep-green">{t(item.subDe, item.subAr, item.subEn)}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </section>
    </main>
  )
}
