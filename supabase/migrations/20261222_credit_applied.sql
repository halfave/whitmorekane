-- Finished claims where the agency applied the credit to other open balances instead of mailing a check.
alter table public.claims drop constraint if exists claims_status_check;
alter table public.claims add constraint claims_status_check check (status in
  ('found','sent','viewed','signed','info_submitted','filed','paid','closed','credit_applied','declined'));
