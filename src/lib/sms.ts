// Optional SMS via Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER).
// Without these variables SMS is skipped and only the email is sent.

export const smsConfigured = () =>
  !!(process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim() && process.env.TWILIO_FROM_NUMBER?.trim())

// "0711 123456" -> "+49711123456", "0049…" -> "+49…". Returns null for anything that isn't a plausible number.
export function toE164(phone: string | null | undefined) {
  const raw = (phone ?? '').replace(/[^\d+]/g, '')
  const e164 = raw.startsWith('+') ? raw : raw.startsWith('00') ? `+${raw.slice(2)}` : raw.startsWith('0') ? `+49${raw.slice(1)}` : null
  return e164 && /^\+\d{8,15}$/.test(e164) ? e164 : null
}

export async function sendSms(to: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID!.trim()
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN!.trim()}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM_NUMBER!.trim(), Body: body }),
  })
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${(await res.text()).slice(0, 300)}`)
}
