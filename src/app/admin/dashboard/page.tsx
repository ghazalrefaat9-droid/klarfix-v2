'use client'

import { Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  AlertCircle,
  Ban,
  BarChart3,
  Calendar,
  CheckCircle,
  Clapperboard,  Clock,
  Download,
  FileText,
  Inbox,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Ruler,
  Settings,
  ShieldCheck,
  Trash2,
  User,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { callApi, logout as logoutSession } from '@/lib/apiClient'
import SettingsPanel from '@/components/admin/SettingsPanel'
import { Modal, ModalButtons, PartnerList, type AdminPartner } from '@/components/admin/PartnersManager'
import RequestPhotos, { splitPhotos } from '@/components/admin/RequestPhotos'
import PartnerOffersModal, { PartnerOffersButton } from '@/components/admin/PartnerOffers'
import AdminNotifications from '@/components/admin/AdminNotifications'
import MediaApproval from '@/components/admin/MediaApproval'
import JobVerificationDetails from '@/components/admin/JobVerificationDetails'
import PayoutsList from '@/components/admin/PayoutsList'
import { BackButton, LogoutButton } from '@/components/DashboardNav'
import RequestsChart from '@/components/admin/RequestsChart'
import { DashboardIcon } from '@/components/IconBadge'
import { BRAND } from '@/lib/brand'
import { markAdminNotificationRead, refreshAdminNotifications } from '@/lib/notificationsClient'

type DeepLink = { kind: 'request' | 'offers' | 'chat' | 'partner' | 'unread'; id: string }

const isId = (v: string | null): v is string => !!v && /^[0-9a-f-]{36}$/i.test(v)

// Reads the bell's target from the URL once, hands it to the dashboard and removes it from the address bar.
function DeepLinks({ onLink }: { onLink: (link: DeepLink) => void }) {
  const params = useSearchParams()
  const router = useRouter()
  const key = params.toString()
  useEffect(() => {
    if (!key) return
    const p = new URLSearchParams(key)
    const link: DeepLink | null = isId(p.get('request'))
      ? { kind: 'request', id: p.get('request')! }
      : isId(p.get('offers'))
        ? { kind: 'offers', id: p.get('offers')! }
        : isId(p.get('chat'))
          ? { kind: 'chat', id: p.get('chat')! }
          : isId(p.get('partner'))
            ? { kind: 'partner', id: p.get('partner')! }
            : p.get('tab') === 'partners'
              ? { kind: 'unread', id: p.get('unread') === '1' ? 'unread' : 'all' }
              : null
    if (link) onLink(link)
    router.replace('/admin/dashboard', { scroll: false })
  }, [key, onLink, router])
  return null
}

type Request = {
  id: string
  customer_name: string | null
  customer_email: string
  customer_phone: string | null
  postcode: string
  service_type: string
  area_sqm: number | null
  message: string | null
  status: string
  partner_id: string | null
  partner_price: number | null
  partner_message: string | null
  created_at: string
  pending_offers?: number
}

type PartnerOption = { id: string; company_name: string }

type Tab = 'start' | 'requests' | 'partners' | 'media' | 'stats' | 'payouts'

const STATUS: Record<string, { label: string; className: string }> = {
  new: { label: 'Neu', className: 'bg-peach text-deep-green' },
  assigned: { label: 'Zugewiesen', className: 'bg-info-soft text-info' },
  offer_sent: { label: 'Angebot gesendet', className: 'bg-category-soft text-category' },
  offer_accepted: { label: 'Bestätigt', className: 'bg-success-soft text-success' },
  offer_rejected: { label: 'Angebot abgelehnt', className: 'bg-danger-soft text-danger-strong' },
  in_progress: { label: 'Partner vor Ort', className: 'bg-info-soft text-info' },
  done: { label: 'Abgeschlossen', className: 'bg-mint text-deep-green/75' },
}

const formatEuro = (v: number | null) =>
  v === null || v === undefined ? null : new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(v))

const card = 'rounded-[20px] bg-white shadow-[0_2px_10px_color-mix(in_srgb,var(--color-deep-green)_5%,transparent)]'
const yesNo = (v: boolean | null) => (v === null || v === undefined ? null : v ? 'Ja' : 'Nein')
const listText = (v: string[] | null) => (v && v.length > 0 ? v.join(', ') : null)
const formatDate = (iso: string | null) => (iso ? new Date(iso).toLocaleString('de-DE') : null)

function DetailModal({
  title,
  subtitle,
  onClose,
  footer,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-deep-green/50 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[24px] bg-white p-6 shadow-2xl sm:rounded-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-deep-green/10 pb-4">
          <div className="min-w-0">
            <h2 className="break-words text-xl font-bold text-deep-green">{title}</h2>
            {subtitle && <p className="text-sm text-deep-green/75">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-deep-green/70 hover:bg-deep-green/5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
      </div>
    </div>
  )
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-deep-green/75">{title}</h3>
      <dl className="grid gap-3 rounded-[16px] bg-mint p-4 text-sm sm:grid-cols-2">{children}</dl>
    </section>
  )
}

function DetailField({ label, value, wide }: { label: string; value?: string | null; wide?: boolean }) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-deep-green/75">{label}</dt>
      <dd className="break-words whitespace-pre-line font-medium text-deep-green">{value || '–'}</dd>
    </div>
  )
}

function QuickAction({
  icon: Icon,
  label,
  subtitle,
  color,
  badge,
  badgeColor,
  active,
  href,
  onClick,
}: {
  icon: LucideIcon
  label: string
  subtitle?: string | null
  color: string
  badge?: string | null
  badgeColor?: string
  active?: boolean
  href?: string
  onClick?: () => void
}) {
  const className = `relative flex h-full flex-col items-start overflow-visible rounded-[22px] bg-white p-3.5 text-left shadow-[0_12px_32px_-14px_color-mix(in_srgb,var(--color-deep-green)_22%,transparent)] transition hover:-translate-y-1 hover:shadow-[0_18px_36px_-14px_color-mix(in_srgb,var(--color-deep-green)_30%,transparent)] sm:p-5 ${
    active ? 'ring-2 ring-teal' : ''
  }`
  const content = (
    <>
      {badge && (
        <span
          className="absolute end-2 top-2 flex h-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none text-white"
          style={{ background: badgeColor ?? color }}
        >
          {badge}
        </span>
      )}
      <DashboardIcon icon={Icon} color={color} />
      {/* Fixed line-heights + 2-line min-heights keep all tiles aligned in the grid. */}
      <span className="mt-3 line-clamp-2 min-h-[36px] text-[13px] font-bold leading-[18px] text-deep-green sm:min-h-[44px] sm:text-base sm:leading-[22px]">
        {label}
      </span>
      <span className="mt-1 line-clamp-2 min-h-[30px] text-[11px] font-medium leading-[15px] text-deep-green/75 sm:min-h-[36px] sm:text-[13px] sm:leading-[18px]">
        {subtitle}
      </span>
    </>
  )
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className} aria-pressed={active}>
      {content}
    </button>
  )
}

function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className={`${card} flex flex-col items-center px-6 py-12 text-center`}>
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-mint text-teal">
        <AlertCircle className="h-8 w-8" />
      </span>
      <p className="mt-4 font-semibold text-deep-green">{title}</p>
      <p className="mt-1 max-w-xs text-[13px] text-deep-green/75">{subtitle}</p>
    </div>
  )
}

export default function AdminDashboardPage() {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('start')
  const [requests, setRequests] = useState<Request[]>([])
  const [partners, setPartners] = useState<PartnerOption[]>([])
  const [trashCount, setTrashCount] = useState(0)
  const [blockedPartners, setBlockedPartners] = useState(0)
  const [partnerTrashCount, setPartnerTrashCount] = useState(0)
  const [newApplications, setNewApplications] = useState(0)
  const [acceptedApplications, setAcceptedApplications] = useState(0)
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [pendingMedia, setPendingMedia] = useState(0)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [detailRequest, setDetailRequest] = useState<Request | null>(null)
  const [detailPartner, setDetailPartner] = useState<AdminPartner | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Request | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [partnerReloadKey, setPartnerReloadKey] = useState(0)
  const [offersRequest, setOffersRequest] = useState<Request | null>(null)
  const [deepLink, setDeepLink] = useState<DeepLink | null>(null)

  // Opening a request marks its notification as read (bell count drops immediately).
  const openRequest = useCallback((r: Request) => {
    setDetailRequest(r)
    void markAdminNotificationRead(`request:${r.id}`)
  }, [])

  // Links from the bell: ?request=… / ?offers=… / ?chat=… / ?partner=… / ?tab=partners&unread=1
  useEffect(() => {
    if (!deepLink) return
    if (deepLink.kind === 'chat' || deepLink.kind === 'partner' || deepLink.kind === 'unread') {
      const id = requestAnimationFrame(() => setTab('partners'))
      return () => cancelAnimationFrame(id)
    }
    if (loading) return
    const r = requests.find((x) => x.id === deepLink.id)
    const id = requestAnimationFrame(() => {
      setTab('requests')
      if (r && deepLink.kind === 'request') openRequest(r)
      if (r && deepLink.kind === 'offers') setOffersRequest(r)
      if (!r) setMessage('Diese Anfrage ist nicht mehr vorhanden.')
      setDeepLink(null)
    })
    return () => cancelAnimationFrame(id)
  }, [deepLink, loading, requests, openRequest])

  const loadData = useCallback(async () => {
    const res = await callApi<{
      requests: Request[]
      partners: PartnerOption[]
      trashCount: number
      blockedPartners: number
      partnerTrashCount: number
      newApplications: number
      acceptedApplications: number
      unreadMessages: number
      pendingMedia: number
    }>('admin', '/api/admin/dashboard')
    if (!res.ok || !res.data) {
      setMessage(res.data?.error ?? 'Daten konnten nicht geladen werden.')
      return
    }
    setRequests(res.data.requests ?? [])
    setPartners(res.data.partners ?? [])
    setTrashCount(res.data.trashCount ?? 0)
    setBlockedPartners(res.data.blockedPartners ?? 0)
    setPartnerTrashCount(res.data.partnerTrashCount ?? 0)
    setNewApplications(res.data.newApplications ?? 0)
    setAcceptedApplications(res.data.acceptedApplications ?? 0)
    setUnreadMessages(res.data.unreadMessages ?? 0)
    setPendingMedia(res.data.pendingMedia ?? 0)
  }, [])

  useEffect(() => {
    const init = async () => {
      if (!localStorage.getItem('admin')) {
        router.replace('/admin/login')
        return
      }
      await loadData()
      setLoading(false)
    }
    init()
  }, [router, loadData])

  // Soft delete only: the request is moved to /admin/trash and can be restored there.
  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setMessage('')
    const res = await callApi('admin', `/api/admin/requests/${deleteTarget.id}`, 'PATCH', { action: 'trash' })
    setDeleting(false)

    if (!res.ok) {
      setMessage(res.data?.error ?? 'Löschen fehlgeschlagen.')
      return
    }
    setRequests((prev) => prev.filter((r) => r.id !== deleteTarget.id))
    setTrashCount((c) => c + 1)
    setDeleteTarget(null)
  }

  async function assignPartner(requestId: string, partnerId: string) {
    setMessage('')
    const res = await callApi('admin', `/api/admin/requests/${requestId}`, 'PATCH', { action: 'assign', partnerId })
    if (!res.ok) {
      setMessage(res.data?.error ?? 'Zuweisung fehlgeschlagen.')
      return
    }
    setMessage('Zuweisung gespeichert.')
    await loadData()
  }

  async function verifyPartner(partner: AdminPartner) {
    setMessage('')
    const { ok, data } = await callApi<{ emailSent?: boolean; warning?: string }>('admin', '/api/admin/verify-partner', 'POST', {
      partnerId: partner.id,
    })
    if (!ok) {
      setMessage(data?.error ?? 'Verifizierung fehlgeschlagen.')
      return
    }
    setMessage(data?.emailSent ? 'Partner verifiziert. Annahme-E-Mail wurde gesendet.' : (data?.warning ?? 'Partner verifiziert.'))
    setDetailPartner({ ...partner, verified: true })
    setPartnerReloadKey((k) => k + 1)
    refreshAdminNotifications()
  }

  function logout() {
    void logoutSession('admin', '/')
  }

  if (loading) {
    return <div className="min-h-screen bg-mint p-8 text-center text-deep-green/75">Lade…</div>
  }

  const partnerName = (id: string | null) => partners.find((p) => p.id === id)?.company_name ?? null

  return (
    <div className="min-h-screen bg-mint">
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
        <BackButton onClick={() => (tab === 'start' ? router.push('/') : setTab('start'))} />
        <header className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-deep-green/75">
              {new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h1 className="text-2xl font-bold text-deep-green sm:text-3xl">Admin-Dashboard</h1>
          </div>
          <AdminNotifications />
        </header>
        <Suspense fallback={null}>
          <DeepLinks onLink={setDeepLink} />
        </Suspense>

        {tab === 'start' && (
          <>
            <div className="mb-5 flex gap-3">
              <button
                type="button"
                onClick={() => setTab('partners')}
                className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-deep-green px-4 text-sm font-semibold text-white hover:opacity-90"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                Nachrichten
                {unreadMessages > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-white">
                    {unreadMessages > 99 ? '99+' : unreadMessages}
                  </span>
                )}
              </button>
              <LogoutButton onConfirm={logout} />
            </div>

            <nav aria-label="Schnellzugriff" className="grid grid-cols-3 gap-3 sm:gap-5">
              <QuickAction icon={FileText} label="Alle Anfragen" color={BRAND.deepGreen} subtitle={`${requests.length} Anfragen`} onClick={() => setTab('requests')} />
              <QuickAction
                icon={Inbox}
                label="Partner-Anträge"
                color={BRAND.teal}
                subtitle={`${acceptedApplications} aktiv • ${newApplications} neu`}
                href="/admin/partner-applications"
              />
              <QuickAction
                icon={Users}
                label="Partner verwalten"
                color={BRAND.teal}
                subtitle={`${partners.length} Partner`}
                onClick={() => setTab('partners')}
                badge={unreadMessages > 0 ? `${unreadMessages} Nachr.` : null}
              />
              <QuickAction
                icon={Clapperboard}
                label="Medien-Freigabe"
                color={BRAND.teal}
                subtitle="Videos & Fotos prüfen"
                onClick={() => setTab('media')}
                badge={pendingMedia > 0 ? String(pendingMedia) : null}
                badgeColor="var(--color-danger)"
              />
              <QuickAction icon={BarChart3} label="Stats" color={BRAND.teal} subtitle="Anfragen im Zeitverlauf" onClick={() => setTab('stats')} />
              <QuickAction icon={Wallet} label="Auszahlungen" color={BRAND.teal} subtitle="Brutto · Provision · Netto" onClick={() => setTab('payouts')} />
              {/* One trash for both: deleted requests and deleted partners (/admin/trash shows both sections). */}
              <QuickAction
                icon={Trash2}
                label={`Papierkorb (${trashCount + partnerTrashCount})`}
                color={BRAND.deepGreen}
                subtitle="Anfragen & Partner"
                href="/admin/trash"
              />
              <QuickAction icon={Ban} label={`Blockiert (${blockedPartners})`} color="var(--color-danger)" subtitle="Gesperrte Partner" href="/admin/partners/blocked" />
              <QuickAction icon={Download} label="Export Center" color={BRAND.deepGreen} subtitle="Backup & Export" href="/admin/export" />
            </nav>
          </>
        )}

        {message && (
          <p className={`${card} mt-4 flex items-center gap-2 p-3 text-sm text-deep-green`}>
            <CheckCircle className="h-4 w-4 shrink-0" /> {message}
          </p>
        )}

        <section className="mt-5">
          {tab === 'requests' &&
            (requests.length === 0 ? (
              <EmptyState
                title="Keine Anfragen vorhanden"
                subtitle="Sobald Kunden über /buchen eine Anfrage senden, erscheint sie hier."
              />
            ) : (
              <ul className="grid gap-3 lg:grid-cols-2">
                {requests.map((r) => {
                  const status = STATUS[r.status] ?? { label: r.status, className: 'bg-mint text-deep-green/75' }
                  return (
                    <li key={r.id} className={`${card} min-w-0 p-4`}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => openRequest(r)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openRequest(r))}
                        className="cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="truncate font-bold text-deep-green">{r.service_type}</h3>
                            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-deep-green/75">
                              <Calendar className="h-3.5 w-3.5" /> {new Date(r.created_at).toLocaleDateString('de-DE')}
                            </p>
                          </div>
                          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${status.className}`}>
                            {status.label}
                          </span>
                        </div>
                        <div className="mt-3 grid gap-1 text-[13px] text-deep-green/75 sm:grid-cols-2">
                          <p className="flex min-w-0 items-center gap-2">
                            <User className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{r.customer_name || '–'}</span>
                          </p>
                          <p className="flex min-w-0 items-center gap-2">
                            <Mail className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{r.customer_email}</span>
                          </p>
                          {r.customer_phone && (
                            <p className="flex items-center gap-2">
                              <Phone className="h-3.5 w-3.5 shrink-0" /> {r.customer_phone}
                            </p>
                          )}
                          <p className="flex items-center gap-2">
                            <MapPin className="h-3.5 w-3.5 shrink-0" /> {r.postcode}
                            {r.area_sqm ? (
                              <>
                                <Ruler className="ml-2 h-3.5 w-3.5 shrink-0" /> {r.area_sqm} m²
                              </>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <PartnerOffersButton
                          count={r.status === 'new' || r.status === 'offer_rejected' ? (r.pending_offers ?? 0) : 0}
                          onClick={() => setOffersRequest(r)}
                        />
                        {r.status === 'offer_sent' && (
                          <span className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-category-soft px-3 text-[13px] font-semibold text-category">
                            <Clock className="h-4 w-4" /> Warten auf Kunde
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <select
                          value={r.partner_id ?? ''}
                          onChange={(e) => assignPartner(r.id, e.target.value)}
                          aria-label="Partner zuweisen"
                          className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-mint px-3 text-[13px] text-deep-green focus:outline-none focus:ring-2 focus:ring-teal"
                        >
                          <option value="">Partner zuweisen…</option>
                          {partners.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.company_name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          aria-label="In den Papierkorb verschieben"
                          title="In den Papierkorb verschieben"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-mint text-deep-green/75 hover:bg-danger/10 hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ))}

          {tab === 'partners' && (
            <PartnerList
              reloadKey={partnerReloadKey}
              onOpenDetails={setDetailPartner}
              onChanged={loadData}
              openChatId={deepLink?.kind === 'chat' ? deepLink.id : null}
              openDetailsId={deepLink?.kind === 'partner' ? deepLink.id : null}
              unreadFirst={deepLink?.kind === 'unread' && deepLink.id === 'unread'}
              onDeepLinkHandled={() => setDeepLink((d) => (d?.kind === 'unread' ? d : null))}
            />
          )}

          {tab === 'media' && <MediaApproval onChanged={loadData} />}

          {tab === 'stats' && <RequestsChart requests={requests} />}

          {tab === 'payouts' && (
            <PayoutsList
              onOpenRequest={(id) => {
                const r = requests.find((x) => x.id === id)
                if (r) openRequest(r)
                else setMessage('Diese Anfrage ist nicht mehr vorhanden.')
              }}
            />
          )}
        </section>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label="Einstellungen"
          title="Einstellungen"
          className="fixed bottom-6 end-6 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-deep-green text-white shadow-[0_6px_16px_color-mix(in_srgb,var(--color-deep-green)_15%,transparent)] transition hover:-translate-y-0.5"
        >
          <Settings className="h-5 w-5" />
        </button>

        {offersRequest && (
          <PartnerOffersModal
            requestId={offersRequest.id}
            title={`${offersRequest.service_type} · ${offersRequest.postcode} · ${new Date(offersRequest.created_at).toLocaleDateString('de-DE')}`}
            requestStatus={offersRequest.status}
            onClose={() => setOffersRequest(null)}
            onSent={async () => {
              setOffersRequest(null)
              setMessage('Angebot an den Kunden gesendet. Warten auf Kunde.')
              refreshAdminNotifications()
              await loadData()
            }}
          />
        )}

        {detailRequest && (
          <DetailModal
            title={detailRequest.service_type}
            subtitle={`Eingegangen am ${formatDate(detailRequest.created_at)}`}
            onClose={() => setDetailRequest(null)}
          >
            <div className="space-y-5">
              <DetailSection title="Kunde">
                <DetailField label="Name" value={detailRequest.customer_name} />
                <DetailField label="E-Mail" value={detailRequest.customer_email} />
                <DetailField label="Telefon" value={detailRequest.customer_phone} />
              </DetailSection>
              <DetailSection title="Auftrag">
                <DetailField label="Leistung" value={detailRequest.service_type} />
                <DetailField label="PLZ" value={detailRequest.postcode} />
                <DetailField label="Fläche" value={detailRequest.area_sqm ? `${detailRequest.area_sqm} m²` : null} />
                <DetailField label="Status" value={STATUS[detailRequest.status]?.label ?? detailRequest.status} />
                <DetailField label="Zugewiesener Partner" value={partnerName(detailRequest.partner_id)} />
                <DetailField label="Angebot" value={formatEuro(detailRequest.partner_price)} />
                <DetailField label="Angebot – Details" value={detailRequest.partner_message} />
                <DetailField label="Anfrage-ID" value={detailRequest.id} />
              </DetailSection>
              <DetailSection title="Nachricht">
                <DetailField label="Nachricht" value={splitPhotos(detailRequest.message).text} wide />
              </DetailSection>
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-deep-green/75">Fotos</h3>
                <div className="rounded-[16px] bg-mint p-4">
                  <RequestPhotos photos={splitPhotos(detailRequest.message).photos} />
                </div>
              </section>
              {['offer_accepted', 'assigned', 'in_progress', 'done'].includes(detailRequest.status) && (
                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-deep-green/75">
                    Verifizierung (GPS · Timer · Code · Unterschrift) / التحقق
                  </h3>
                  <div className="rounded-[16px] bg-mint p-4">
                    <JobVerificationDetails requestId={detailRequest.id} />
                  </div>
                </section>
              )}
            </div>
          </DetailModal>
        )}

        {detailPartner && (
          <DetailModal
            title={detailPartner.company_name}
            subtitle={detailPartner.verified ? 'Verifiziert' : 'Ausstehend'}
            onClose={() => setDetailPartner(null)}
            footer={
              <>
                <button
                  type="button"
                  onClick={() => setDetailPartner(null)}
                  className="min-h-[44px] rounded-xl bg-mint px-5 font-medium text-deep-green hover:bg-deep-green/10"
                >
                  Schließen
                </button>
                {!detailPartner.verified && !detailPartner.deleted_at && (
                  <button
                    type="button"
                    onClick={() => verifyPartner(detailPartner)}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl bg-cta px-5 font-semibold text-white shadow-[0_10px_24px_-8px_color-mix(in_srgb,var(--color-cta)_65%,transparent)] transition hover:-translate-y-0.5 hover:bg-cta-hover"
                  >
                    <ShieldCheck className="h-4 w-4" /> Verifizieren
                  </button>
                )}
              </>
            }
          >
            <div className="space-y-5">
              <DetailSection title="Person">
                <DetailField label="Vorname" value={detailPartner.first_name} />
                <DetailField label="Nachname" value={detailPartner.last_name} />
              </DetailSection>
              <DetailSection title="Firma">
                <DetailField label="Firmenname" value={detailPartner.company_name} />
                <DetailField label="Rechtsform" value={detailPartner.legal_form} />
                <DetailField label="Mitarbeiterzahl" value={detailPartner.employee_count} />
                <DetailField label="Preis" value={detailPartner.hourly_rate !== null ? `${detailPartner.hourly_rate} €/Std.` : null} />
                <DetailField label="Haftpflichtversicherung" value={yesNo(detailPartner.has_liability_insurance)} />
                <DetailField label="Gewerbeanmeldung" value={yesNo(detailPartner.has_trade_license)} />
                <DetailField label="Status" value={detailPartner.verified ? 'Verifiziert' : 'Ausstehend'} />
                <DetailField label="Registriert am" value={formatDate(detailPartner.created_at)} />
                <DetailField label="AGB akzeptiert am" value={formatDate(detailPartner.terms_accepted_at)} />
              </DetailSection>
              <DetailSection title="Kontakt">
                <DetailField label="E-Mail" value={detailPartner.email} />
                <DetailField label="Telefon" value={detailPartner.phone} />
                <DetailField label="Website" value={detailPartner.website} />
              </DetailSection>
              <DetailSection title="Standort">
                <DetailField label="Straße" value={detailPartner.street} />
                <DetailField label="PLZ" value={detailPartner.postcode} />
                <DetailField label="Stadt" value={detailPartner.city} />
              </DetailSection>
              <DetailSection title="Leistungen & Erfahrung">
                <DetailField label="Reinigungsarten" value={listText(detailPartner.services)} wide />
                <DetailField
                  label="Erfahrung"
                  value={detailPartner.experience_years !== null ? `${detailPartner.experience_years} Jahre` : null}
                />
                <DetailField label="Sprachen" value={listText(detailPartner.languages)} />
                <DetailField label="Verfügbarkeit" value={detailPartner.availability} wide />
                <DetailField label="Beschreibung" value={detailPartner.description} wide />
              </DetailSection>
              <section>
                <div className="mb-2 flex items-center gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-deep-green/75">Dokumente</h3>
                  {detailPartner.license_url && detailPartner.insurance_url && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                      <CheckCircle className="h-3.5 w-3.5" /> Vollständig
                    </span>
                  )}
                </div>
                <ul className="divide-y divide-deep-green/10 rounded-[16px] bg-mint px-4 text-sm">
                  {[
                    { label: 'Gewerbe', url: detailPartner.license_url, missing: 'Kein Gewerbenachweis' },
                    { label: 'Haftpflicht', url: detailPartner.insurance_url, missing: 'Keine Haftpflichtversicherung' },
                    { label: 'Logo', url: detailPartner.logo_url, missing: 'Kein Logo (optional)' },
                  ].map((doc) => (
                    <li key={doc.label} className="flex min-h-[48px] items-center justify-between gap-3 py-2">
                      <span className="font-medium text-deep-green">{doc.label}</span>
                      {doc.url ? (
                        <a href={doc.url} target="_blank" rel="noopener noreferrer" className="font-medium text-teal underline hover:opacity-80">
                          ✅ Öffnen
                        </a>
                      ) : (
                        <span className="text-deep-green/75">❌ {doc.missing}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </DetailModal>
        )}

        {settingsOpen && (
          <DetailModal title="Einstellungen" onClose={() => setSettingsOpen(false)}>
            <Link
              href="/admin/settings"
              className="mb-5 flex min-h-[48px] items-center justify-between rounded-2xl bg-white px-4 font-semibold text-deep-green shadow-[0_4px_14px_-6px_color-mix(in_srgb,var(--color-deep-green)_25%,transparent)] transition hover:-translate-y-0.5"
            >
              <span dir="auto">🔐 Export-PIN ändern · تغيير PIN للتصدير</span>
              <span aria-hidden>→</span>
            </Link>
            <SettingsPanel onMessage={setMessage} />
          </DetailModal>
        )}

        {deleteTarget && (
          <Modal title="In Papierkorb verschieben?" onClose={() => setDeleteTarget(null)}>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger">
              <Trash2 className="h-6 w-6" />
            </div>
            <p className="text-center text-sm text-deep-green/75">Die Anfrage wird in den Papierkorb verschoben und kann dort wiederhergestellt werden.</p>
            <p className="mt-3 text-center text-xs text-deep-green/75">
              {deleteTarget.customer_name || deleteTarget.customer_email} · {deleteTarget.postcode}
            </p>
            <ModalButtons onCancel={() => setDeleteTarget(null)} confirmLabel="Verschieben" danger busy={deleting} onConfirm={confirmDelete} />
          </Modal>
        )}
      </main>
    </div>
  )
}
