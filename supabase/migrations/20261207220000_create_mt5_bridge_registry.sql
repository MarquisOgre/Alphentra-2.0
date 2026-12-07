-- Alphentra Bridge device and terminal registry.
-- Browser users have read-only access. Trusted Bridge ingestion will write through a server-side endpoint.
create table if not exists public.mt5_bridges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_name text not null check (char_length(trim(device_name)) between 2 and 100),
  bridge_version text,
  platform text not null default 'windows' check (platform in ('windows')),
  status text not null default 'offline' check (status in ('offline','online','revoked')),
  last_seen_at timestamptz,
  paired_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mt5_bridges_id_user_unique unique(id,user_id),
  constraint mt5_bridges_revocation_state check ((status='revoked') = (revoked_at is not null))
);
create index if not exists mt5_bridges_user_created_idx on public.mt5_bridges(user_id,created_at desc);
alter table public.mt5_bridges enable row level security;
revoke all on public.mt5_bridges from anon, authenticated;
grant select on public.mt5_bridges to authenticated;
grant all on public.mt5_bridges to service_role;
create policy "Users can view own MT5 bridges" on public.mt5_bridges for select to authenticated using ((select auth.uid())=user_id);

create table if not exists public.mt5_terminals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bridge_id uuid not null,
  terminal_name text not null check (char_length(trim(terminal_name)) between 2 and 120),
  terminal_path text,
  broker_server text,
  account_login_masked text,
  account_currency text,
  account_company text,
  terminal_build text,
  connection_status text not null default 'unknown' check (connection_status in ('unknown','connected','disconnected')),
  last_seen_at timestamptz,
  discovered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mt5_terminal_owner_bridge_fk foreign key (bridge_id,user_id) references public.mt5_bridges(id,user_id) on delete cascade
);
create unique index if not exists mt5_terminals_bridge_path_idx on public.mt5_terminals(bridge_id,terminal_path) where terminal_path is not null;
create index if not exists mt5_terminals_user_seen_idx on public.mt5_terminals(user_id,last_seen_at desc);
alter table public.mt5_terminals enable row level security;
revoke all on public.mt5_terminals from anon, authenticated;
grant select on public.mt5_terminals to authenticated;
grant all on public.mt5_terminals to service_role;
create policy "Users can view own MT5 terminals" on public.mt5_terminals for select to authenticated using ((select auth.uid())=user_id);

create or replace function public.set_mt5_bridge_updated_at()
returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end;
$$;
revoke all on function public.set_mt5_bridge_updated_at() from public,anon,authenticated;
create trigger set_mt5_bridge_updated_at before update on public.mt5_bridges for each row execute function public.set_mt5_bridge_updated_at();
create trigger set_mt5_terminal_updated_at before update on public.mt5_terminals for each row execute function public.set_mt5_bridge_updated_at();
