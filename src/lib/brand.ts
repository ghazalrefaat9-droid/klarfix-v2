// KlarFix palette for TypeScript. The UI source of truth is the @theme block in src/app/globals.css.

// For inline styles in components: always resolve to the CSS tokens.
export const BRAND = {
  mint: 'var(--color-mint)',
  white: 'var(--color-white)',
  peach: 'var(--color-peach)',
  deepGreen: 'var(--color-deep-green)',
  teal: 'var(--color-teal)',
  cta: 'var(--color-cta)',
} as const

// HTML e-mails cannot read CSS variables, so they use this mirror of the approved hexes.
// Keep in sync with globals.css.
export const BRAND_HEX = {
  mint: '#EAF6F1',
  white: '#FFFFFF',
  peach: '#FFDDD2',
  deepGreen: '#123F35',
  teal: '#006D77',
  cta: '#B34A1F',
} as const