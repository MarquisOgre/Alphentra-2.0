create type public.app_role as enum ('customer', 'creator', 'admin', 'super_admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'customer',
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id),
  unique (user_id, role)
);

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id),
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index user_roles_user_id_idx on public.user_roles(user_id);
create index admin_audit_logs_created_at_idx on public.admin_audit_logs(created_at desc);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;
revoke all on function public.has_role(uuid, public.app_role) from public;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), nullif(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do update set email = excluded.email, updated_at = now();

  if lower(coalesce(new.email, '')) = 'alphentra.ai@gmail.com' then
    insert into public.user_roles (user_id, role)
    values (new.id, 'super_admin'::public.app_role)
    on conflict (user_id, role) do nothing;
  else
    insert into public.user_roles (user_id, role)
    values (new.id, 'customer'::public.app_role)
    on conflict (user_id, role) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_alphentra on auth.users;
create trigger on_auth_user_created_alphentra
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.profiles (id, email, display_name)
select id, coalesce(email, ''), nullif(raw_user_meta_data ->> 'display_name', '')
from auth.users on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
select id, 'super_admin'::public.app_role from auth.users
where lower(coalesce(email, '')) = 'alphentra.ai@gmail.com'
on conflict (user_id, role) do nothing;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.admin_audit_logs enable row level security;

grant select, update on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.admin_audit_logs to authenticated;

create policy "Users can read their own profile"
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

create policy "Users can update their own profile"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Admins can read all profiles"
on public.profiles for select to authenticated
using (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'super_admin'::public.app_role)
);

create policy "Users can read their own roles"
on public.user_roles for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Admins can read all roles"
on public.user_roles for select to authenticated
using (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'super_admin'::public.app_role)
);

create policy "Admins can read audit logs"
on public.admin_audit_logs for select to authenticated
using (
  public.has_role((select auth.uid()), 'admin'::public.app_role)
  or public.has_role((select auth.uid()), 'super_admin'::public.app_role)
);

comment on table public.user_roles is 'Trusted role grants. Client-side role mutation is intentionally not permitted.';
comment on table public.admin_audit_logs is 'Append-only administrative audit records; writes are reserved for trusted server-side workflows.';
