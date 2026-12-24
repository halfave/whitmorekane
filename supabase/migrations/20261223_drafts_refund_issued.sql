-- Signer info saved before signing, who holds the refund check, and the jobs that go with them.
-- NOT applied to production until approved.

-- 1. Signer info saved before signing. Server access only.
create table public.claim_drafts (
  claim_id         uuid primary key references public.claims(id) on delete cascade,
  signer_name      text check (char_length(signer_name)  <= 120),
  signer_title     text check (char_length(signer_title) <= 120),
  signer_email     text check (char_length(signer_email) <= 254),
  started_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  alerted_at       timestamptz,
  reminder_sent_at timestamptz,
  opted_out_at     timestamptz
);
alter table public.claim_drafts enable row level security;
revoke all on public.claim_drafts from anon, authenticated;
grant select, insert, update, delete on public.claim_drafts to service_role;

-- 2. Who holds the refund check. check_received_on stays the date the FIRM received it.
alter table public.claims
  add column check_holder text check (check_holder in ('firm','owner')),
  add column owner_reported_check_at timestamptz;
update public.claims set check_holder = 'firm'
  where check_received_on is not null and check_holder is null;

-- One fee invoice per claim.
create unique index payments_one_fee_invoice on public.payments (claim_id) where kind = 'fee_invoiced';

-- One "credit changed" alert per claim per new credit level, so a balance feed that flips
-- back and forth between two values cannot alert twice.
create table public.credit_alerts (
  claim_id        uuid not null references public.claims(id) on delete cascade,
  credit          numeric not null,
  previous_credit numeric,
  snapshot_date   date not null,
  alerted_at      timestamptz not null default now(),
  primary key (claim_id, credit)
);
alter table public.credit_alerts enable row level security;
revoke all on public.credit_alerts from anon, authenticated;
grant select, insert, update, delete on public.credit_alerts to service_role;

-- Filed claims whose total credit is lower in the newest daily snapshot than in the one before it.
-- Read-only. Credit is the negative part of balance_due; only records found on both days are compared.
create or replace function public.wk_credit_drops()
returns table (claim_id uuid, snapshot_date date, previous_date date, previous_credit numeric, credit numeric)
language sql stable set search_path to 'public' as $$
  with days as (select distinct s.snapshot_date d from balance_snapshots s order by 1 desc limit 2),
  span as (select max(d) latest, min(d) prior, count(*) n from days),
  per_claim as (
    select coalesce(c.merged_into, c.id) as claim_id,
           sum(greatest(-p.balance_due, 0)) as previous_credit,
           sum(greatest(-n.balance_due, 0)) as credit
    from span
    join balance_snapshots n on n.snapshot_date = span.latest
    join balance_snapshots p on p.ticket_number = n.ticket_number and p.snapshot_date = span.prior
    join claims c on c.id = n.claim_id
    where span.n = 2 and n.found and p.found and n.balance_due is not null and p.balance_due is not null
    group by 1
  )
  select pc.claim_id, span.latest, span.prior, pc.previous_credit, pc.credit
  from per_claim pc cross join span
  join claims c on c.id = pc.claim_id
  where c.status = 'filed' and pc.credit < pc.previous_credit;
$$;
revoke execute on function public.wk_credit_drops() from public, anon, authenticated;
grant execute on function public.wk_credit_drops() to service_role;

-- 3. Every 10 minutes, ask the site to run the portal jobs (unsigned-draft alert, next-day reminder,
-- credit-changed alert). Does nothing until the secret "wk_cron_secret" exists in Vault.
create or replace function public.wk_run_portal_jobs() returns integer
language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare secret text; resp record;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'wk_cron_secret';
  if secret is null then return null; end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '60');
  select * into resp from extensions.http((
    'POST', 'https://whitmorekane.com/api/cron/portal-jobs',
    array[extensions.http_header('authorization', 'Bearer ' || secret)],
    'application/json', '{}')::extensions.http_request);
  return resp.status;
end $$;
revoke execute on function public.wk_run_portal_jobs() from public, anon, authenticated;
select cron.schedule('portal-jobs', '*/10 * * * *', 'select public.wk_run_portal_jobs()');
