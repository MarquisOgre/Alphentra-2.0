create table if not exists public.ai_ea_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check (char_length(trim(title)) between 2 and 120),
 prompt text not null check (char_length(trim(prompt)) between 30 and 12000),
 status text not null default 'draft' check (status in ('draft','queued','generated','failed')),
 generated_spec jsonb,
 model_name text,
 error_message text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists ai_ea_requests_user_updated_idx on public.ai_ea_requests(user_id,updated_at desc);
alter table public.ai_ea_requests enable row level security;
grant select,insert,update,delete on public.ai_ea_requests to authenticated;
grant all on public.ai_ea_requests to service_role;
create policy "Users can view own AI EA requests" on public.ai_ea_requests for select to authenticated using ((select auth.uid())=user_id);
create policy "Users can create own AI EA requests" on public.ai_ea_requests for insert to authenticated with check ((select auth.uid())=user_id);
create policy "Users can update own AI EA requests" on public.ai_ea_requests for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "Users can delete own AI EA requests" on public.ai_ea_requests for delete to authenticated using ((select auth.uid())=user_id);
create or replace function public.set_ai_ea_request_updated_at()
returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end;
$$;
revoke all on function public.set_ai_ea_request_updated_at() from public,anon,authenticated;
create trigger set_ai_ea_request_updated_at before update on public.ai_ea_requests for each row execute function public.set_ai_ea_request_updated_at();
