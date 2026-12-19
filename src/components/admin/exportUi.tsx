import Link from 'next/link'

// Shared look for the export/settings pages: warm white background, dark green titles, orange primary buttons.
export const pageClass = 'min-h-screen bg-mint'
export const cardClass = 'rounded-[24px] bg-white shadow-[0_12px_32px_-14px_color-mix(in_srgb,var(--color-deep-green)_22%,transparent)]'
export const btnPrimary =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-cta px-6 font-bold text-white shadow-[0_10px_24px_-8px_color-mix(in_srgb,var(--color-cta)_65%,transparent)] transition hover:-translate-y-0.5 hover:bg-cta-hover disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none'
export const fieldClass =
  'w-full rounded-[14px] border-[1.5px] border-deep-green/20 bg-white px-3.5 py-2.5 text-deep-green outline-none transition focus:border-teal focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-teal)_20%,transparent)] disabled:opacity-45'

export function BackToAdmin({ label = '← رجوع للأدمن' }: { label?: string }) {
  return (
    <Link
      href="/admin/dashboard"
      dir="auto"
      className="inline-flex min-h-[44px] items-center rounded-[14px] bg-white px-4 text-sm font-semibold text-deep-green shadow-[0_4px_14px_-6px_color-mix(in_srgb,var(--color-deep-green)_25%,transparent)] transition hover:-translate-y-0.5"
    >
      {label}
    </Link>
  )
}
