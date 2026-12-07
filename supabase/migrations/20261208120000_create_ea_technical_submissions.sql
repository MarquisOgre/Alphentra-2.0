create table if not exists public.ea_submissions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  version text not null default '1.0.0',
  developer text not null default '',
  category text not null default 'Other',
  summary text not null default '',
  description text not null default '',
  status text not null default 'draft' check (status in ('draft','submitted','in_review','approved','rejected')),
  review_notes text not null default '',
  submission_details jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ea_submissions_status_created_idx on public.ea_submissions(status, created_at desc);
alter table public.ea_submissions enable row level security;
grant select, insert, update, delete on public.ea_submissions to authenticated;
grant all on public.ea_submissions to service_role;
create policy "Admins manage EA technical submissions"
on public.ea_submissions for all to authenticated
using (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  or (select public.has_role((select auth.uid()), 'super_admin'::public.app_role))
)
with check (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  or (select public.has_role((select auth.uid()), 'super_admin'::public.app_role))
);
create or replace function public.set_ea_submissions_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger set_ea_submissions_updated_at
before update on public.ea_submissions
for each row execute function public.set_ea_submissions_updated_at();
