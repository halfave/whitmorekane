-- "Someone else pays our violations": the owner sends an upload-only link to their accountant, bookkeeper or managing agent.
-- The link holder can add receipts to this one claim and nothing else: they cannot see or change the agreement.
create table if not exists public.record_handoffs (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims(id) on delete cascade,
  token text not null unique,
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days',
  last_opened_at timestamptz,
  open_count int not null default 0
);
create index if not exists record_handoffs_claim_idx on public.record_handoffs (claim_id, created_at desc);
alter table public.record_handoffs enable row level security;
grant select, insert, update, delete on public.record_handoffs to service_role;
revoke all on public.record_handoffs from anon, authenticated;
