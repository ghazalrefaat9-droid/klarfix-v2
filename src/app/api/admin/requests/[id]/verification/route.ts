import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/session'
import { jsonError } from '@/lib/partnerAdmin'
import { listEvents, loadPayout, loadVerification } from '@/lib/jobVerification'

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v)

// Full verification record of one job for the admin (DSGVO proof): code, GPS, timer, signature, events, payout.
export async function GET(_request: Request, ctx: RouteContext<'/api/admin/requests/[id]/verification'>) {
  const denied = await requireAdmin()
  if (denied) return denied
  const { id } = await ctx.params
  if (!isUuid(id)) return jsonError('Anfrage nicht gefunden.', 404)

  try {
    const [verification, events, payout] = await Promise.all([loadVerification(id, true), listEvents(id), loadPayout(id)])
    if (verification) verification.sign_token_hash = null
    return NextResponse.json({ verification, events, payout })
  } catch (err) {
    console.error('Admin verification load failed:', err)
    return jsonError('Verifizierung konnte nicht geladen werden. Wurde job_verification.sql ausgeführt?', 500)
  }
}
