import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/session'
import { jsonError } from '@/lib/partnerAdmin'
import { commissionPercent, listPayouts } from '@/lib/jobVerification'

// Released partner payouts (gross, commission, net). No real payment yet – only the release record.
export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied
  try {
    const [payouts, percent] = await Promise.all([listPayouts(), commissionPercent()])
    const sum = (key: 'gross_amount' | 'commission_amount' | 'net_amount') =>
      Math.round(payouts.reduce((s, p) => s + (p[key] ?? 0), 0) * 100) / 100
    return NextResponse.json({
      payouts,
      commissionPercent: percent,
      totals: { gross: sum('gross_amount'), commission: sum('commission_amount'), net: sum('net_amount') },
    })
  } catch (err) {
    console.error('Payouts load failed:', err)
    return jsonError('Auszahlungen konnten nicht geladen werden. Wurde job_verification.sql ausgeführt?', 500)
  }
}
