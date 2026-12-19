'use client'

import { useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { Eraser } from 'lucide-react'
import { useLang } from '@/components/LanguageProvider'
import { CHECKLIST, type Checklist, type ChecklistKey } from '@/lib/verificationRules'
import { BRAND_HEX } from '@/lib/brand'

export type SignaturePayload = { signature: string; signerName: string; checklist: Checklist }

const WIDTH = 600
const HEIGHT = 220
const EMPTY: Record<ChecklistKey, boolean> = { bad: false, kueche: false, boden: false }

// Customer confirms the checklist (Bad ✓ Küche ✓ Boden ✓) and signs with finger/mouse. Used on the partner's
// phone (customer on site) and on the customer's own phone (/unterschrift/[token]).
export default function SignatureForm({
  defaultName = '',
  busy,
  error,
  onSubmit,
}: {
  defaultName?: string
  busy: boolean
  error?: string
  onSubmit: (payload: SignaturePayload) => void
}) {
  const { t, lang } = useLang()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [hasInk, setHasInk] = useState(false)
  const [checked, setChecked] = useState(EMPTY)
  const [name, setName] = useState(defaultName)
  const [localError, setLocalError] = useState('')

  function point(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - rect.left) / rect.width) * WIDTH, y: ((e.clientY - rect.top) / rect.height) * HEIGHT }
  }

  function start(e: PointerEvent<HTMLCanvasElement>) {
    const ctx = e.currentTarget.getContext('2d')
    if (!ctx) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    const { x, y } = point(e)
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = BRAND_HEX.deepGreen
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 0.1, y + 0.1)
    ctx.stroke()
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const ctx = e.currentTarget.getContext('2d')
    if (!ctx) return
    const { x, y } = point(e)
    ctx.lineTo(x, y)
    ctx.stroke()
    setHasInk(true)
  }

  function end() {
    drawing.current = false
  }

  function clear() {
    const canvas = canvasRef.current
    canvas?.getContext('2d')?.clearRect(0, 0, WIDTH, HEIGHT)
    setHasInk(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setLocalError('')
    if (!CHECKLIST.every((c) => checked[c.key])) {
      setLocalError(t('Bitte alle Punkte der Checkliste bestätigen.', 'يرجى تأكيد جميع بنود قائمة التحقق.', 'Please confirm every checklist item.'))
      return
    }
    if (!name.trim()) {
      setLocalError(t('Bitte Namen eingeben.', 'يرجى إدخال الاسم.', 'Please enter the name.'))
      return
    }
    if (!hasInk || !canvasRef.current) {
      setLocalError(t('Bitte im Feld unterschreiben.', 'يرجى التوقيع في الحقل.', 'Please sign in the box.'))
      return
    }
    onSubmit({ signature: canvasRef.current.toDataURL('image/png'), signerName: name.trim(), checklist: { bad: true, kueche: true, boden: true } })
  }

  const label = (c: (typeof CHECKLIST)[number]) => (lang === 'ar' ? c.ar : lang === 'en' ? c.en : c.de)
  const shownError = localError || error

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('Checkliste', 'قائمة التحقق', 'Checklist')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {CHECKLIST.map((c) => (
            <label
              key={c.key}
              className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 text-sm font-semibold transition ${
                checked[c.key] ? 'border-teal bg-mint text-teal' : 'border-primary/20 bg-white text-primary'
              }`}
            >
              <input
                type="checkbox"
                checked={checked[c.key]}
                onChange={(e) => setChecked((prev) => ({ ...prev, [c.key]: e.target.checked }))}
                className="h-4 w-4 accent-teal"
              />
              {label(c)} {checked[c.key] ? '✓' : ''}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block text-sm font-medium">
        {t('Name des Kunden', 'اسم العميل', 'Customer name')} *
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={100}
          autoComplete="name"
          className="mt-1 min-h-[44px] w-full rounded-lg border border-primary/20 bg-white px-3 py-2"
        />
      </label>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-sm font-medium">{t('Unterschrift des Kunden', 'توقيع العميل', 'Customer signature')} *</span>
          <button type="button" onClick={clear} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary/70 hover:bg-primary/5">
            <Eraser className="h-3.5 w-3.5" /> {t('Löschen', 'مسح', 'Clear')}
          </button>
        </div>
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
          aria-label={t('Unterschriftsfeld', 'حقل التوقيع', 'Signature field')}
          className="block h-[160px] w-full touch-none rounded-lg border-2 border-dashed border-primary/30 bg-white"
        />
      </div>

      {shownError && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {shownError}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="min-h-[48px] w-full rounded-lg bg-cta px-5 font-semibold text-white hover:bg-cta-hover disabled:opacity-50"
      >
        {busy ? t('Wird gespeichert…', 'جارٍ الحفظ…', 'Saving…') : t('Unterschreiben & abschließen', 'وقّع وأنهِ الطلب', 'Sign & complete')}
      </button>
    </form>
  )
}
