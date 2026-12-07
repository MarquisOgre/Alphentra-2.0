revoke update on table public.profiles from authenticated;
grant update (display_name, avatar_url, updated_at) on table public.profiles to authenticated;

create or replace function public.set_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_profile_updated_at();

comment on column public.profiles.email is 'Synced from Supabase Auth. Users cannot edit this cached email value directly.';
