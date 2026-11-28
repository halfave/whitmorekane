-- Claims filed together on one refund request: the other rows point at the primary claim and are hidden from lists.
alter table public.claims add column if not exists merged_into uuid references public.claims(id);
create index if not exists claims_merged_into_idx on public.claims(merged_into);
