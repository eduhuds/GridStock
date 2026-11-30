-- Billing is authoritative here, outside the legacy app_meta snapshots.
create table if not exists public.billing_accounts (
  company_id text primary key,
  state jsonb not null,
  revision bigint not null default 0
);
alter table public.billing_accounts enable row level security;
revoke all on public.billing_accounts from anon, authenticated;
grant select, insert, update on public.billing_accounts to service_role;

create table if not exists public.landing_events (
  day date not null default current_date,
  visitor text not null,
  event text not null check (event in ('visit','demo','features','pricing','contact')),
  primary key (day,visitor,event)
);
alter table public.landing_events enable row level security;
revoke all on public.landing_events from anon, authenticated;
grant select, insert, delete on public.landing_events to service_role;
