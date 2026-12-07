create table if not exists public.ea_test_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  source_type text not null check (source_type in ('official_ea','marketplace_ea','ea_builder','ai_ea_builder','external_ea')),
  source_id uuid,
  test_type text not null check (test_type in ('historical','real_ticks','visual','optimization','walk_forward','robustness','monte_carlo','multi_symbol','multi_timeframe','forward','demo')),
  symbol text not null check (char_length(trim(symbol)) between 2 and 32),
  timeframe text not null check (timeframe in ('M1','M2','M3','M4','M5','M6','M10','M12','M15','M20','M30','H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1')),
  date_from date,
  date_to date,
  modelling_mode text not null default 'every_tick' check (modelling_mode in ('every_tick','real_ticks','1m_ohlc','open_prices')),
  initial_deposit numeric(20,2) not null default 10000 check (initial_deposit > 0),
  deposit_currency text not null default 'USD' check (deposit_currency in ('USD','EUR','GBP','JPY','AUD','CAD','CHF','NZD')),
  leverage text not null default '1:100',
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings)='object'),
  status text not null default 'draft' check (status in ('draft','queued','waiting_for_bridge','running','completed','failed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ea_test_job_date_range check (date_from is null or date_to is null or date_from <= date_to)
);
create index if not exists ea_test_jobs_user_created_idx on public.ea_test_jobs(user_id,created_at desc);
create index if not exists ea_test_jobs_status_idx on public.ea_test_jobs(status);
alter table public.ea_test_jobs enable row level security;
revoke all on public.ea_test_jobs from anon, authenticated;
grant select, insert, update, delete on public.ea_test_jobs to authenticated;
grant all on public.ea_test_jobs to service_role;
create policy "Users can view own EA test jobs" on public.ea_test_jobs for select to authenticated using ((select auth.uid())=user_id);
create policy "Users can create own EA test jobs" on public.ea_test_jobs for insert to authenticated with check ((select auth.uid())=user_id and status='draft');
create policy "Users can update own draft EA test jobs" on public.ea_test_jobs for update to authenticated using ((select auth.uid())=user_id and status='draft') with check ((select auth.uid())=user_id and status='draft');
create policy "Users can delete own draft EA test jobs" on public.ea_test_jobs for delete to authenticated using ((select auth.uid())=user_id and status='draft');
create or replace function public.set_ea_test_job_updated_at()
returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end;
$$;
revoke all on function public.set_ea_test_job_updated_at() from public,anon,authenticated;
create trigger set_ea_test_job_updated_at before update on public.ea_test_jobs for each row execute function public.set_ea_test_job_updated_at();
create table if not exists public.ea_test_results (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.ea_test_jobs(id) on delete cascade,
  engine text not null default 'mt5_strategy_tester',
  verification_level text not null check (verification_level in ('backtest','forward_test','demo','live_verified')),
  metrics jsonb not null default '{}'::jsonb check (jsonb_typeof(metrics)='object'),
  equity_curve jsonb not null default '[]'::jsonb check (jsonb_typeof(equity_curve)='array'),
  report_path text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ea_test_results_completed_idx on public.ea_test_results(completed_at desc);
alter table public.ea_test_results enable row level security;
revoke all on public.ea_test_results from anon,authenticated;
grant select on public.ea_test_results to authenticated;
grant all on public.ea_test_results to service_role;
create policy "Users can view results for own test jobs" on public.ea_test_results for select to authenticated
using (exists (select 1 from public.ea_test_jobs j where j.id=job_id and j.user_id=(select auth.uid())));
