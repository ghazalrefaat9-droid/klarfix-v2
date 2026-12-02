'use client'

import { useEffect, useState, type FormEvent } from 'react'
import PasswordInput from '@/components/PasswordInput'

const inputClass =
  'mt-1 w-full rounded-lg border border-primary/20 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30'

type Loaded = { email: string; companyName: string; contactEmail: string; commissionPercent?: number }

export default function SettingsPanel({ onMessage }: { onMessage: (msg: string) => void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [companyName, setCompanyName] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [commission, setCommission] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const res = await fetch('/api/admin/settings')
      if (!res.ok) {
        setError('Einstellungen konnten nicht geladen werden.')
        return
      }
      const data = (await res.json()) as Loaded
      setLoaded(data)
      setCompanyName(data.companyName)
      setContactEmail(data.contactEmail)
      setCommission(String(data.commissionPercent ?? ''))
    }
    load()
  }, [])

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    if (newPassword && newPassword !== confirmPassword) {
      setError('Die neuen Passwörter stimmen nicht überein.')
      return
    }

    setSaving(true)
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword,
        newEmail,
        newPassword,
        companyName,
        contactEmail,
        ...(commission.trim() ? { commissionPercent: commission } : {}),
      }),
    })
    const data = (await res.json().catch(() => ({}))) as { error?: string; email?: string }
    setSaving(false)

    if (!res.ok) {
      setError(data.error ?? 'Speichern fehlgeschlagen.')
      return
    }

    if (data.email) {
      localStorage.setItem('admin', JSON.stringify({ email: data.email }))
    }
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setNewEmail('')
    onMessage('Einstellungen gespeichert.')

    const reload = await fetch('/api/admin/settings')
    if (reload.ok) {
      const fresh = (await reload.json()) as Loaded
      setLoaded(fresh)
      setCompanyName(fresh.companyName)
      setContactEmail(fresh.contactEmail)
      setCommission(String(fresh.commissionPercent ?? ''))
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl space-y-6 rounded-xl bg-card p-6 shadow-sm">
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Allgemein</h2>
        <label className="block text-sm font-medium">
          Firmenname
          <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">
          Kontakt-E-Mail für Benachrichtigungen
          <input
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            className={inputClass}
          />
        </label>
      </section>

      <section className="space-y-4 border-t border-primary/10 pt-6">
        <h2 className="text-lg font-semibold">Auszahlungen / المدفوعات</h2>
        <label className="block text-sm font-medium">
          Provision in % (wird bei Freigabe vom Partner-Betrag abgezogen)
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max="100"
            step="0.01"
            value={commission}
            onChange={(e) => setCommission(e.target.value)}
            className={inputClass}
          />
        </label>
      </section>

      <section className="space-y-4 border-t border-primary/10 pt-6">
        <h2 className="text-lg font-semibold">Zugang</h2>
        <p className="text-sm text-primary/70">
          Aktuelle Admin-E-Mail: <span className="font-medium text-primary">{loaded?.email || '–'}</span>
        </p>
        <label className="block text-sm font-medium">
          Neue E-Mail (leer lassen, wenn unverändert)
          <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">
          Neues Passwort (mind. 8 Zeichen, leer lassen, wenn unverändert)
          <PasswordInput
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium">
          Neues Passwort wiederholen
          <PasswordInput
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={inputClass}
          />
        </label>
      </section>

      <section className="space-y-4 border-t border-primary/10 pt-6">
        <label className="block text-sm font-medium">
          Aktuelles Passwort (zur Bestätigung erforderlich) *
          <PasswordInput
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        {error && <p className="text-sm text-primary">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-card hover:bg-primary-hover disabled:opacity-50"
          >
            {saving ? 'Speichern…' : 'Einstellungen speichern'}
          </button>
        </div>
      </section>
    </form>
  )
}
