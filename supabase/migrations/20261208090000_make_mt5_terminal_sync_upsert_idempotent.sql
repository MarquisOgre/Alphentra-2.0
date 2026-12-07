-- Give terminal sync a non-partial conflict target for safe idempotent upserts.
alter table public.mt5_terminals alter column terminal_path set not null;
drop index if exists public.mt5_terminals_bridge_path_idx;
create unique index if not exists mt5_terminals_bridge_path_uidx on public.mt5_terminals(bridge_id,terminal_path);
