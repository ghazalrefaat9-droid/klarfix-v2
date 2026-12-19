import { CAMPAIGN_TEXT, SITE_NAME, sendMail } from '@/lib/mailer'
import { BRAND_HEX } from '@/lib/brand'
import { NO_PHOTO_TEXT, formatDuration } from '@/lib/verificationRules'

// Customer emails of the photo-free verification. Every email is German + Arabic.
const escapeHtml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const button = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 20px;background:${BRAND_HEX.cta};color:${BRAND_HEX.white};text-decoration:none;border-radius:8px;font-weight:bold">${escapeHtml(label)}</a>`

const codeBox = (code: string) =>
  `<p style="font-size:32px;font-weight:bold;letter-spacing:8px;color:${BRAND_HEX.deepGreen};margin:12px 0">${escapeHtml(code)}</p>`

const time = (iso: string) => new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })

function compose(de: string[], ar: string[], extraHtml = '') {
  const text = [...de, '', '—', '', ...ar, '', NO_PHOTO_TEXT, '', CAMPAIGN_TEXT].join('\n')
  const html = `
    <div>${de.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}</div>
    ${extraHtml}
    <hr style="border:none;border-top:1px solid #ddd;margin:20px 0">
    <div dir="rtl" style="text-align:right">${ar.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}</div>
    <p style="font-size:13px;opacity:.75">${escapeHtml(NO_PHOTO_TEXT)}</p>
    <p>${escapeHtml(CAMPAIGN_TEXT)}</p>`
  return { text, html }
}

export async function sendBookingCode(opts: { to: string; name: string | null; service: string; code: string }) {
  const { text, html } = compose(
    [
      opts.name ? `Guten Tag ${opts.name},` : 'Guten Tag,',
      `vielen Dank für Ihre Anfrage „${opts.service}“.`,
      `Ihr persönlicher 4-stelliger Abschluss-Code: ${opts.code}`,
      'Bitte geben Sie diesen Code NUR dem Partner, wenn die Reinigung fertig ist. Ohne Code kann der Auftrag nicht abgeschlossen werden.',
    ],
    [
      opts.name ? `مرحباً ${opts.name}،` : 'مرحباً،',
      `شكراً لطلبك „${opts.service}“.`,
      `رمز الإنهاء الشخصي المكوّن من 4 أرقام: ${opts.code}`,
      'يرجى إعطاء هذا الرمز للشريك فقط عند انتهاء التنظيف. لا يمكن إنهاء الطلب بدون الرمز.',
    ],
    codeBox(opts.code),
  )
  await sendMail(opts.to, `Ihr Abschluss-Code / رمز الإنهاء – ${SITE_NAME}`, text, html)
}

// `code` is only set when the code was created just now (bookings from before the verification system).
export async function sendPartnerArrived(opts: { to: string; name: string | null; service: string; arrivedAt: string; code?: string }) {
  const { text, html } = compose(
    [
      opts.name ? `Guten Tag ${opts.name},` : 'Guten Tag,',
      `Der Partner ist da. Ihre Reinigung „${opts.service}“ hat um ${time(opts.arrivedAt)} begonnen (GPS-bestätigt).`,
      ...(opts.code ? [`Ihr Abschluss-Code: ${opts.code} – bitte nur nach der Reinigung an den Partner geben.`] : []),
    ],
    [
      opts.name ? `مرحباً ${opts.name}،` : 'مرحباً،',
      `الشريك وصل. بدأ التنظيف „${opts.service}“ في ${time(opts.arrivedAt)} (مؤكَّد عبر GPS).`,
      ...(opts.code ? [`رمز الإنهاء: ${opts.code} – يرجى إعطاؤه للشريك فقط بعد انتهاء التنظيف.`] : []),
    ],
    opts.code ? codeBox(opts.code) : '',
  )
  await sendMail(opts.to, `Der Partner ist da / الشريك وصل – ${SITE_NAME}`, text, html)
}

export async function sendSignLink(opts: { to: string; name: string | null; service: string; url: string }) {
  const { text, html } = compose(
    [
      opts.name ? `Guten Tag ${opts.name},` : 'Guten Tag,',
      `Ihre Reinigung „${opts.service}“ ist fertig. Bitte bestätigen Sie die Checkliste (Bad, Küche, Boden) mit Ihrer Unterschrift:`,
      opts.url,
    ],
    [
      opts.name ? `مرحباً ${opts.name}،` : 'مرحباً،',
      `انتهى التنظيف „${opts.service}“. يرجى تأكيد قائمة التحقق (الحمام، المطبخ، الأرضية) بتوقيعك:`,
      opts.url,
    ],
    `<p>${button(opts.url, 'Jetzt unterschreiben / وقّع الآن')}</p>`,
  )
  await sendMail(opts.to, `Bitte unterschreiben / يرجى التوقيع – ${SITE_NAME}`, text, html)
}

export async function sendJobCompleted(opts: { to: string; name: string | null; service: string; durationSeconds: number | null }) {
  const duration = opts.durationSeconds !== null ? formatDuration(opts.durationSeconds) : '–'
  const { text, html } = compose(
    [
      opts.name ? `Guten Tag ${opts.name},` : 'Guten Tag,',
      `Ihr Auftrag „${opts.service}“ ist abgeschlossen. Dauer: ${duration}. Vielen Dank für Ihre Unterschrift!`,
    ],
    [opts.name ? `مرحباً ${opts.name}،` : 'مرحباً،', `اكتمل طلبك „${opts.service}“. المدة: ${duration}. شكراً لتوقيعك!`],
  )
  await sendMail(opts.to, `Auftrag abgeschlossen / اكتمل الطلب – ${SITE_NAME}`, text, html)
}
