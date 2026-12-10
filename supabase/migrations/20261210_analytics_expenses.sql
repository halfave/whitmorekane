-- First-party usage events, business expenses, and letter tracking on claims (applied 2026-12-10).
create table if not exists public.events (
  id bigserial primary key, at timestamptz not null default now(), source text not null default 'web', event text not null,
  session_id text, claim_id uuid references public.claims(id) on delete set null, claim_code text, path text, referrer text,
  props jsonb not null default '{}'::jsonb, device text, ua text, ip_hash text
);
create index if not exists events_at_idx on public.events (at desc);
create index if not exists events_claim_idx on public.events (claim_code, at);
create index if not exists events_event_idx on public.events (event, at);
create index if not exists events_session_idx on public.events (session_id, at);
alter table public.events enable row level security;

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(), spent_on date not null default current_date, vendor text not null,
  category text not null default 'Other', description text, amount numeric(12,2) not null, is_estimate boolean not null default false,
  reference text, created_at timestamptz not null default now()
);
alter table public.expenses enable row level security;

alter table public.claims add column if not exists letter_sent_at timestamptz;
alter table public.claims add column if not exists letter_ids text[];
