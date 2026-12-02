import { NextResponse } from 'next/server'
import { checkPassword, hashPassword, loadAdmin, saveAdminSettings } from '@/lib/adminAuth'
import { ADMIN_COOKIE, adminVersion, requireAdmin, setSession } from '@/lib/session'
import { commissionPercent } from '@/lib/jobVerification'

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied
  try {
    const [admin, commission] = await Promise.all([loadAdmin(), commissionPercent()])
    return NextResponse.json({
      email: admin.email,
      companyName: admin.companyName,
      contactEmail: admin.contactEmail,
      commissionPercent: commission,
    })
  } catch {
    return NextResponse.json({ error: 'Server-Fehler.' }, { status: 500 })
  }
}

type SettingsBody = {
  currentPassword?: unknown
  newEmail?: unknown
  newPassword?: unknown
  companyName?: unknown
  contactEmail?: unknown
  commissionPercent?: unknown
}

function str(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export async function POST(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied
  const body = (await request.json().catch(() => null)) as SettingsBody | null
  const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
  const newEmail = str(body?.newEmail).toLowerCase()
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''
  const companyName = str(body?.companyName)
  const contactEmail = str(body?.contactEmail)

  if (newEmail && !newEmail.includes('@')) {
    return NextResponse.json({ error: 'Ungültige E-Mail-Adresse.' }, { status: 400 })
  }
  if (newPassword && newPassword.length < 8) {
    return NextResponse.json({ error: 'Das neue Passwort muss mindestens 8 Zeichen haben.' }, { status: 400 })
  }
  const commission = body?.commissionPercent === undefined ? null : Number(String(body.commissionPercent).replace(',', '.'))
  if (commission !== null && (!Number.isFinite(commission) || commission < 0 || commission > 100)) {
    return NextResponse.json({ error: 'Provision muss zwischen 0 und 100 % liegen.' }, { status: 400 })
  }

  try {
    const admin = await loadAdmin()
    if (!checkPassword(currentPassword, admin.passwordHash)) {
      return NextResponse.json({ error: 'Das aktuelle Passwort ist falsch.' }, { status: 401 })
    }

    const values: Record<string, string> = {
      admin_email: newEmail || admin.email,
      admin_password_hash: hashPassword(newPassword || currentPassword),
    }
    if (typeof body?.companyName === 'string') values.company_name = companyName
    if (typeof body?.contactEmail === 'string') values.contact_email = contactEmail
    // Only applies to payouts released from now on; already released payouts keep their rate.
    if (commission !== null) values.commission_percent = String(Math.round(commission * 100) / 100)

    await saveAdminSettings(values)
    // Email/password changed → re-issue the session so this browser stays logged in.
    await setSession(ADMIN_COOKIE, values.admin_email.toLowerCase(), adminVersion(values.admin_password_hash))

    return NextResponse.json({ ok: true, email: newEmail || admin.email })
  } catch {
    return NextResponse.json({ error: 'Speichern fehlgeschlagen.' }, { status: 500 })
  }
}
