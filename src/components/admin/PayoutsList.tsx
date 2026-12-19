'use client'

import { useEffect, useState } from 'react'
import { Wallet } from 'lucide-react'
import { callApi } from '@/lib/apiClient'
import NoPhotoNotice from '@/components/NoPhotoNotice'
import type { Payout } from '@/lib/verificationRules'

type Row = Payout & { request_id: string; partner_name: string; service_type: string; postcode: string; customer_name: string | null }
type Data = { payouts: Row[]; commissionPercent: number; totals: { gross: number; commission: number; net: number } }

const euro = (v: number | null) => (v === null ? '–' : new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(v))
const STATUS: Record<Payout['status'], string> = { released: 'Freigegeben / مُفرَج عنها', price_missing: 'Preis fehlt / السعر مفقود', paid: 'Ausgezahlt / تم الدفع' }

// Released partner payouts after the customer's signature (gross − commission = net). No real payment yet.
export default function PayoutsList({ onOpenRequest }: { onOpenRequest: (requestId: string) => void }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const res = await callApi<Data>('admin', '/api/admin/payouts')
      if (res.ok && res.data) setData(res.data)
      else setError(res.data?.error ?? 'Auszahlungen konnten nicht geladen werden.')
    }
    load()
  }, [])

  const card = 'rounded-[20px] bg-white shadow-[0_2px_10px_color-mix(in_srgb,var(--color-deep-green)_5%,transparent)]'
  if (error) return <p className={`${card} p-4 text-sm text-danger`}>{error}</p>
  if (!data) return <p className="text-center text-deep-green/75">Lade…</p>

  return (
    <div className="space-y-4">
      <div className={`${card} p-5`}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-deep-green">
          <Wallet className="h-5 w-5" /> Auszahlungen / المدفوعات
        </h2>
        <p className="mt-1 text-sm text-deep-green/75">
          Nach Unterschrift des Kunden automatisch freigegeben · Provision aktuell {data.commissionPercent}% (Einstellungen)
        </p>
        <NoPhotoNotice className="mt-3" />
        <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
          {[
            ['Brutto / الإجمالي', data.totals.gross],
            ['Provision / العمولة', data.totals.commission],
            ['Netto an Partner / الصافي', data.totals.net],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-[12px] bg-mint p-3">
              <dt className="text-[12px] text-deep-green/75">{label}</dt>
              <dd className="text-lg font-bold text-deep-green">{euro(value as number)}</dd>
            </div>
          ))}
        </dl>
      </div>

      {data.payouts.length === 0 ? (
        <p className={`${card} p-8 text-center text-deep-green/75`}>Noch keine freigegebenen Auszahlungen.</p>
      ) : (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[760px] text-sm text-deep-green">
            <thead className="border-b border-deep-green/10 bg-mint text-[12px] uppercase tracking-wide text-deep-green/75">
              <tr>
                <th className="px-4 py-3 text-start">Datum</th>
                <th className="px-4 py-3 text-start">Partner</th>
                <th className="px-4 py-3 text-start">Auftrag</th>
                <th className="px-4 py-3 text-end">Brutto</th>
                <th className="px-4 py-3 text-end">Provision</th>
                <th className="px-4 py-3 text-end">Netto</th>
                <th className="px-4 py-3 text-start">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-deep-green/5">
              {data.payouts.map((p) => (
                <tr key={p.request_id} onClick={() => onOpenRequest(p.request_id)} className="cursor-pointer hover:bg-mint">
                  <td className="whitespace-nowrap px-4 py-3">{new Date(p.released_at).toLocaleDateString('de-DE')}</td>
                  <td className="px-4 py-3 font-medium">{p.partner_name}</td>
                  <td className="px-4 py-3">
                    {p.service_type} · {p.postcode}
                    {p.customer_name ? ` · ${p.customer_name}` : ''}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-end">{euro(p.gross_amount)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-end">
                    {euro(p.commission_amount)} ({p.commission_percent}%)
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-end font-bold">{euro(p.net_amount)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${p.status === 'price_missing' ? 'bg-danger-soft text-danger-strong' : 'bg-success-soft text-success'}`}>
                      {STATUS[p.status]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
