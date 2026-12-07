create table if not exists public.ea_products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  summary text not null default '',
  description text not null default '',
  strategy_type text not null default 'Other',
  version text not null default '1.0.0',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  pricing_currency text not null default 'USD',
  monthly_price numeric(12,2),
  annual_price numeric(12,2),
  package_path text,
  changelog text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ea_products_nonnegative_prices check (
    (monthly_price is null or monthly_price >= 0) and
    (annual_price is null or annual_price >= 0)
  )
);
create index if not exists ea_products_status_updated_idx on public.ea_products(status, updated_at desc);
alter table public.ea_products enable row level security;
grant select, insert, update, delete on public.ea_products to authenticated;
grant all on public.ea_products to service_role;
create policy "Published EAs are visible to customers" on public.ea_products for select to authenticated using (status = 'published');
create policy "Admins can read all EAs" on public.ea_products for select to authenticated using ((select public.has_role(auth.uid(), 'admin'::public.app_role)) or (select public.has_role(auth.uid(), 'super_admin'::public.app_role)));
create policy "Admins can create official EAs" on public.ea_products for insert to authenticated with check ((select public.has_role(auth.uid(), 'admin'::public.app_role)) or (select public.has_role(auth.uid(), 'super_admin'::public.app_role)));
create policy "Admins can update official EAs" on public.ea_products for update to authenticated using ((select public.has_role(auth.uid(), 'admin'::public.app_role)) or (select public.has_role(auth.uid(), 'super_admin'::public.app_role))) with check ((select public.has_role(auth.uid(), 'admin'::public.app_role)) or (select public.has_role(auth.uid(), 'super_admin'::public.app_role)));
create policy "Admins can delete official EAs" on public.ea_products for delete to authenticated using ((select public.has_role(auth.uid(), 'admin'::public.app_role)) or (select public.has_role(auth.uid(), 'super_admin'::public.app_role)));
create or replace function public.set_ea_products_updated_at() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end; $$;
create trigger set_ea_products_updated_at before update on public.ea_products for each row execute function public.set_ea_products_updated_at();
