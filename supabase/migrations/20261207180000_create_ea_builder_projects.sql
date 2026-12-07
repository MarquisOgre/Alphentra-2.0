create table if not exists public.ea_builder_projects (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(trim(name)) between 2 and 100),
 description text not null default '',
 symbol text not null default 'EURUSD',
 timeframe text not null default 'H1',
 strategy_type text not null default 'Trend Following',
 entry_conditions jsonb not null default '[]'::jsonb check (jsonb_typeof(entry_conditions)='array'),
 exit_conditions jsonb not null default '[]'::jsonb check (jsonb_typeof(exit_conditions)='array'),
 risk_settings jsonb not null default '{"risk_mode":"percent","risk_value":1,"max_positions":1,"stop_loss_points":300,"take_profit_points":600,"use_trailing_stop":false}'::jsonb check (jsonb_typeof(risk_settings)='object'),
 status text not null default 'draft' check (status in ('draft','ready_for_generation','archived')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists ea_builder_projects_user_updated_idx on public.ea_builder_projects(user_id,updated_at desc);
alter table public.ea_builder_projects enable row level security;
grant select,insert,update,delete on public.ea_builder_projects to authenticated;
grant all on public.ea_builder_projects to service_role;
create policy "Users can view their own EA builder projects" on public.ea_builder_projects for select to authenticated using ((select auth.uid())=user_id);
create policy "Users can create their own EA builder projects" on public.ea_builder_projects for insert to authenticated with check ((select auth.uid())=user_id);
create policy "Users can update their own EA builder projects" on public.ea_builder_projects for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "Users can delete their own EA builder projects" on public.ea_builder_projects for delete to authenticated using ((select auth.uid())=user_id);
create or replace function public.set_ea_builder_project_updated_at()
returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end;
$$;
revoke all on function public.set_ea_builder_project_updated_at() from public,anon,authenticated;
create trigger set_ea_builder_project_updated_at before update on public.ea_builder_projects for each row execute function public.set_ea_builder_project_updated_at();
