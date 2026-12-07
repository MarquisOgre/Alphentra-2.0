-- Marketplace creator onboarding and independent EA catalogue.
-- Creator role grants and product moderation are reserved for trusted admin workflows.
create table if not exists public.creator_applications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 display_name text not null check (char_length(trim(display_name)) between 2 and 80),
 experience text not null check (char_length(trim(experience)) between 20 and 2000),
 portfolio_url text,
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 review_notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id)
);
create index if not exists creator_applications_status_created_idx on public.creator_applications(status, created_at desc);
alter table public.creator_applications enable row level security;
grant select, insert on public.creator_applications to authenticated;
grant all on public.creator_applications to service_role;
create policy "Users can view own creator application" on public.creator_applications for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can submit own creator application" on public.creator_applications for insert to authenticated with check ((select auth.uid()) = user_id and status = 'pending' and reviewed_by is null and reviewed_at is null);
create policy "Admins can view creator applications" on public.creator_applications for select to authenticated using (public.has_role((select auth.uid()), 'admin') or public.has_role((select auth.uid()), 'super_admin'));

create table if not exists public.marketplace_products (
 id uuid primary key default gen_random_uuid(),
 creator_id uuid not null references auth.users(id) on delete restrict,
 name text not null check (char_length(trim(name)) between 2 and 100),
 slug text not null unique,
 summary text not null check (char_length(trim(summary)) between 20 and 300),
 description text not null default '',
 strategy_type text not null default 'Other',
 version text not null default '1.0.0',
 status text not null default 'draft' check (status in ('draft','submitted','in_review','published','rejected','archived')),
 pricing_currency text not null default 'USD',
 monthly_price numeric(12,2) check (monthly_price is null or monthly_price >= 0),
 annual_price numeric(12,2) check (annual_price is null or annual_price >= 0),
 creator_share_percent numeric(5,2) not null default 70 check (creator_share_percent between 0 and 100),
 package_path text,
 changelog text not null default '',
 rejection_reason text,
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 published_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists marketplace_products_status_updated_idx on public.marketplace_products(status, updated_at desc);
create index if not exists marketplace_products_creator_idx on public.marketplace_products(creator_id, updated_at desc);
alter table public.marketplace_products enable row level security;
grant select, insert, update on public.marketplace_products to authenticated;
grant all on public.marketplace_products to service_role;
create policy "Published marketplace products visible to customers" on public.marketplace_products for select to authenticated using (status = 'published');
create policy "Creators can view own marketplace products" on public.marketplace_products for select to authenticated using ((select auth.uid()) = creator_id);
create policy "Admins can view all marketplace products" on public.marketplace_products for select to authenticated using (public.has_role((select auth.uid()), 'admin') or public.has_role((select auth.uid()), 'super_admin'));
create policy "Approved creators can create marketplace drafts" on public.marketplace_products for insert to authenticated with check (
 (select auth.uid()) = creator_id and status = 'draft'
 and exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid()) and ur.role = 'creator')
);
create policy "Creators can update own unreviewed marketplace drafts" on public.marketplace_products for update to authenticated using (
 (select auth.uid()) = creator_id and status in ('draft','rejected')
 and exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid()) and ur.role = 'creator')
) with check (
 (select auth.uid()) = creator_id and status in ('draft','submitted')
 and exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid()) and ur.role = 'creator')
);
create or replace function public.set_marketplace_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
revoke all on function public.set_marketplace_updated_at() from public, anon, authenticated;
create trigger set_marketplace_products_updated_at before update on public.marketplace_products for each row execute function public.set_marketplace_updated_at();
create trigger set_creator_applications_updated_at before update on public.creator_applications for each row execute function public.set_marketplace_updated_at();
