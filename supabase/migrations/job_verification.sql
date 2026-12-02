-- Verifizierung ohne Fotos: GPS + Timer + 4-stelliger Kunden-Code + digitale Unterschrift.
-- Kein Foto - Nur GPS + Code + Unterschrift / بدون صور - فقط GPS + كود + توقيع
--
-- Ablauf: Kunde bucht (Code wird erzeugt und NUR an den Kunden gegeben) -> Partner nimmt an ->
-- "Ich bin da" (GPS <= 100 m, Status in_progress, Timer startet) -> "Reinigung fertig" (Timer stoppt) ->
-- Code-Eingabe -> Unterschrift des Kunden auf Checkliste (vor Ort oder per Link) -> Status done + Auszahlung freigegeben.
--
-- DSGVO: GPS, Zeiten, Code-Prüfung und Unterschrift werden als Leistungsnachweis gespeichert (Art. 6 Abs. 1 lit. b/f).
-- Nur der Server (service role) hat Zugriff; anon/authenticated sehen nichts.
-- Vor dem Deployment im Supabase SQL Editor ausführen. Löscht keine Daten. Kann gefahrlos mehrfach ausgeführt werden.

-- 1) Ein Nachweis pro Auftrag
create table if not exists public.job_verifications (
  request_id uuid primary key references public.requests(id) on delete cascade,
  -- Abschluss-Code: nur der Kunde erhält ihn (Danke-Seite + E-Mail), Partner sehen ihn nie.
  completion_code text not null check (completion_code ~ '^[0-9]{4}$'),
  code_attempts int not null default 0,
  code_locked_until timestamptz,
  code_verified_at timestamptz,
  -- Zielkoordinaten (geokodierte Kundenadresse)
  target_lat double precision,
  target_lng double precision,
  -- "Ich bin da"
  arrived_at timestamptz,
  arrival_lat double precision,
  arrival_lng double precision,
  arrival_accuracy_m double precision,
  arrival_distance_m double precision,
  -- "Reinigung fertig"
  finished_at timestamptz,
  duration_seconds int,
  -- Unterschrift (PNG als Data-URL) auf der Checkliste
  signature_data text,
  signer_name text,
  signature_method text check (signature_method in ('partner_device', 'customer_link')),
  signed_at timestamptz,
  signature_ip text,
  signature_user_agent text,
  checklist jsonb,
  -- Fern-Unterschrift: nur der SHA-256-Hash des Links wird gespeichert
  sign_token_hash text,
  sign_link_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists job_verifications_sign_token_idx
  on public.job_verifications (sign_token_hash) where sign_token_hash is not null;

-- 2) Protokoll aller Schritte (auch abgelehnte GPS-Versuche und falsche Codes)
create table if not exists public.job_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  partner_id uuid,
  event text not null,
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  distance_m double precision,
  details jsonb,
  created_at timestamptz not null default now()
);

create index if not exists job_events_request_idx on public.job_events (request_id, created_at);

-- 3) Auszahlung an den Partner (noch kein echtes Payment, nur Freigabe)
create table if not exists public.partner_payouts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.requests(id) on delete cascade,
  -- set null: payout records stay as proof even if a partner is deleted permanently.
  partner_id uuid references public.partners(id) on delete set null,
  gross_amount numeric(10, 2),
  commission_percent numeric(5, 2) not null,
  commission_amount numeric(10, 2),
  net_amount numeric(10, 2),
  -- released = freigegeben, price_missing = Auftrag ohne Preis (Admin prüft), paid = ausgezahlt
  status text not null default 'released' check (status in ('released', 'price_missing', 'paid')),
  released_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists partner_payouts_partner_idx on public.partner_payouts (partner_id, released_at desc);

-- 4) Provision (änderbar in den Admin-Einstellungen)
insert into public.admin_settings (key, value, updated_at)
values ('commission_percent', '15', now())
on conflict (key) do nothing;

-- 5) Nur der Server darf zugreifen
alter table public.job_verifications enable row level security;
alter table public.job_events enable row level security;
alter table public.partner_payouts enable row level security;
revoke all on public.job_verifications from anon, authenticated;
revoke all on public.job_events from anon, authenticated;
revoke all on public.partner_payouts from anon, authenticated;

-- Neuer Status "in_progress" (Partner ist vor Ort). Eine evtl. vorhandene Status-Prüfung kennt ihn nicht.
alter table public.requests drop constraint if exists requests_status_check;

notify pgrst, 'reload schema';
