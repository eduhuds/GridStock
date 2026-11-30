-- Atomic operational state, including registry, sessions, permissions and inventory.
-- Billing remains independent in billing_accounts with its own compare-and-swap.
create table if not exists public.gridstock_state (
  id boolean primary key default true check (id),
  revision bigint not null default 0,
  state jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.gridstock_state enable row level security;
revoke all on public.gridstock_state from anon, authenticated;
grant select, insert, update on public.gridstock_state to service_role;

-- Lazy cutover: import existing data in one transaction on the first new request.
-- Existing tables stay intact as a migration backup, never as a second writer.
create or replace function public.gridstock_read_state() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  saved public.gridstock_state%rowtype;
  root_data jsonb := '{}'::jsonb;
  registry_data jsonb;
  tenants jsonb := '{}'::jsonb;
  rows_data jsonb;
  table_name text;
  item record;
  owner_data jsonb;
begin
  select * into saved from public.gridstock_state where id = true;
  if not found then
    foreach table_name in array array['users','sessions','app_meta','warehouses','products','technicians','product_locations','stock_balances','movements'] loop
      if table_name = 'app_meta' then
        select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) into rows_data from public.app_meta m
          where key <> '__platform_registry__' and key not like '__company_db__:%' and key not like '__access_policy__:%';
      else
        execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t', table_name) into rows_data;
      end if;
      root_data := root_data || jsonb_build_object(table_name, rows_data);
    end loop;
    root_data := root_data || jsonb_build_object('company_audit','[]'::jsonb);
    select value::jsonb into registry_data from public.app_meta where key='__platform_registry__';
    registry_data := coalesce(registry_data, '{}'::jsonb);
    if registry_data->'masterAccount' is null or registry_data->'masterAccount' = 'null'::jsonb then
      select jsonb_build_object('username', username, 'password_hash', password_hash) into owner_data from public.users where id='u-admin';
      registry_data := registry_data || jsonb_build_object('masterAccount',owner_data);
    end if;
    registry_data := jsonb_build_object('companies','[]'::jsonb,'masterSessions','[]'::jsonb,'platformAudit','[]'::jsonb,'registrations','[]'::jsonb,'platformAdmins','[]'::jsonb,'financeEntries','[]'::jsonb) || registry_data;
    for item in select key, value from public.app_meta where key like '__company_db__:%' loop
      tenants := tenants || jsonb_build_object(substr(item.key,length('__company_db__:')+1),item.value::jsonb);
    end loop;
    -- Access revocations are authoritative over the legacy inventory snapshot.
    for item in select key, value from public.app_meta where key like '__access_policy__:%' loop
      if item.key='__access_policy__:root' then
        select coalesce(jsonb_agg(r), '[]'::jsonb) into rows_data from jsonb_array_elements(root_data->'app_meta') r where r->>'key'<>'company_access_v1';
        root_data := jsonb_set(root_data,'{app_meta}', rows_data || jsonb_build_array(jsonb_build_object('key','company_access_v1','value',item.value)));
      elsif tenants ? substr(item.key,length('__access_policy__:')+1) then
        tenants := jsonb_set(tenants,array[substr(item.key,length('__access_policy__:')+1),'accessPolicies'],item.value::jsonb);
      end if;
    end loop;
    insert into public.gridstock_state(id,state) values(true,jsonb_build_object('root',root_data,'registry',registry_data,'companies',tenants)) on conflict(id) do nothing;
    select * into saved from public.gridstock_state where id=true;
  end if;
  return jsonb_build_object('revision',saved.revision,'state',saved.state);
end $$;

create or replace function public.gridstock_commit_state(expected_revision bigint, next_state jsonb) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if jsonb_typeof(next_state->'root') is distinct from 'object' or jsonb_typeof(next_state->'registry') is distinct from 'object' or jsonb_typeof(next_state->'companies') is distinct from 'object' then
    raise exception 'Invalid operational state';
  end if;
  update public.gridstock_state set state=next_state, revision=revision+1, updated_at=now()
    where id=true and revision=expected_revision;
  return found;
end $$;
revoke all on function public.gridstock_read_state() from public, anon, authenticated;
revoke all on function public.gridstock_commit_state(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.gridstock_read_state() to service_role;
grant execute on function public.gridstock_commit_state(bigint,jsonb) to service_role;
