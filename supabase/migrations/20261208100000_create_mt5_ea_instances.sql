create table if not exists public.mt5_ea_instances (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 bridge_id uuid not null references public.mt5_bridges(id) on delete cascade,
 terminal_path text not null,
 chart_id text not null,
 ea_name text not null,
 symbol text not null,
 timeframe text not null,
 status text not null default 'running' check(status in ('running','stopped')),
 first_seen_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(bridge_id,terminal_path,chart_id)
);
create index if not exists mt5_ea_instances_user_seen_idx on public.mt5_ea_instances(user_id,last_seen_at desc);
alter table public.mt5_ea_instances enable row level security;
create policy "Users read own EA instances" on public.mt5_ea_instances for select to authenticated using ((select auth.uid())=user_id);
revoke all on public.mt5_ea_instances from anon,authenticated;
grant select on public.mt5_ea_instances to authenticated;
grant all on public.mt5_ea_instances to service_role;
