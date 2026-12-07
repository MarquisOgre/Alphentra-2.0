-- Pairing challenge and device credential hash for Alphentra Bridge.
alter table public.mt5_bridges add column if not exists device_token_hash text unique;
create table if not exists public.mt5_bridge_pair_codes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 code_hash text not null unique,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists mt5_bridge_pair_codes_user_created_idx on public.mt5_bridge_pair_codes(user_id,created_at desc);
alter table public.mt5_bridge_pair_codes enable row level security;
revoke all on public.mt5_bridge_pair_codes from anon, authenticated;
grant all on public.mt5_bridge_pair_codes to service_role;
