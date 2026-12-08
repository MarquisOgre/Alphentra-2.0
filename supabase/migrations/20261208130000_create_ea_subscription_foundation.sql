-- EA subscription and payment-verification foundation.
-- Client roles can read their own records; only trusted server workflows may create or activate them.
create table if not exists public.ea_subscription_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  ea_id uuid not null references public.ea_submissions(id) on delete restrict,
  plan_interval text not null check (plan_interval in ('monthly','annual')),
  amount numeric(18,8) not null check (amount > 0),
  pricing_currency text not null check (pricing_currency ~ '^[A-Z]{3,8}$'),
  payment_asset text not null check (payment_asset in ('BNB','USDT')),
  chain_id bigint not null default 56 check (chain_id = 56),
  wallet_address text check (wallet_address is null or wallet_address ~ '^0x[a-fA-F0-9]{40}$'),
  transaction_hash text check (transaction_hash is null or transaction_hash ~ '^0x[a-fA-F0-9]{64}$'),
  status text not null default 'pending_payment' check (status in ('pending_payment','pending_verification','confirmed','failed','expired','cancelled','refunded')),
  verification_note text,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  verified_at timestamptz,
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  unique(transaction_hash)
);
create index if not exists ea_subscription_orders_user_created_idx on public.ea_subscription_orders(user_id, created_at desc);
create index if not exists ea_subscription_orders_status_created_idx on public.ea_subscription_orders(status, created_at desc);
alter table public.ea_subscription_orders enable row level security;
grant select on public.ea_subscription_orders to authenticated;
grant all on public.ea_subscription_orders to service_role;
create policy "Customers can view their own subscription orders" on public.ea_subscription_orders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins can view all subscription orders" on public.ea_subscription_orders
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) or (select public.has_role((select auth.uid()), 'super_admin'::public.app_role)));

create table if not exists public.ea_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  ea_id uuid not null references public.ea_submissions(id) on delete restrict,
  order_id uuid not null unique references public.ea_subscription_orders(id) on delete restrict,
  plan_interval text not null check (plan_interval in ('monthly','annual')),
  status text not null default 'active' check (status in ('active','expired','cancelled','suspended','refunded')),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  auto_renew boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ea_subscription_dates_valid check (expires_at > starts_at)
);
create index if not exists ea_subscriptions_user_status_expiry_idx on public.ea_subscriptions(user_id, status, expires_at desc);
create index if not exists ea_subscriptions_ea_status_idx on public.ea_subscriptions(ea_id, status);
alter table public.ea_subscriptions enable row level security;
grant select on public.ea_subscriptions to authenticated;
grant all on public.ea_subscriptions to service_role;
create policy "Customers can view their own EA subscriptions" on public.ea_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins can view all EA subscriptions" on public.ea_subscriptions
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) or (select public.has_role((select auth.uid()), 'super_admin'::public.app_role)));

create or replace function public.set_ea_subscription_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.set_ea_subscription_updated_at() from public, anon, authenticated;
create trigger set_ea_subscriptions_updated_at before update on public.ea_subscriptions
  for each row execute function public.set_ea_subscription_updated_at();
