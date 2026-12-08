-- Alphentra 2.0: admin-managed public payment configuration
create table if not exists public.platform_settings (
  id text primary key default 'payments',
  treasury_wallet text not null,
  alph_token_contract text,
  usdt_token_contract text,
  chain_id integer not null default 56 check (chain_id = 56),
  payments_enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  constraint platform_settings_treasury_wallet_check check (treasury_wallet ~ '^0x[a-fA-F0-9]{40}$'),
  constraint platform_settings_alph_contract_check check (alph_token_contract is null or alph_token_contract ~ '^0x[a-fA-F0-9]{40}$'),
  constraint platform_settings_usdt_contract_check check (usdt_token_contract is null or usdt_token_contract ~ '^0x[a-fA-F0-9]{40}$')
);
alter table public.platform_settings enable row level security;
grant select on public.platform_settings to anon, authenticated;
grant update on public.platform_settings to authenticated;
drop policy if exists "Public can read payment display settings" on public.platform_settings;
create policy "Public can read payment display settings" on public.platform_settings for select to anon, authenticated using (true);
drop policy if exists "Admins can update payment settings" on public.platform_settings;
create policy "Admins can update payment settings" on public.platform_settings for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role) or public.has_role((select auth.uid()), 'super_admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role) or public.has_role((select auth.uid()), 'super_admin'::public.app_role));
insert into public.platform_settings (id, treasury_wallet, chain_id, payments_enabled)
values ('payments', '0x6241c1b3104bd641f52a96310604eE215A189Cc2', 56, false)
on conflict (id) do nothing;
