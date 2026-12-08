create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(trim(subject)) between 3 and 160),
  category text not null default 'general' check (category in ('account','billing','metamask','mt5_bridge','official_eas','marketplace','strategy_lab','testing','technical','general')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'ai_active' check (status in ('ai_active','open','in_progress','waiting_customer','resolved','closed')),
  channel text not null default 'ai' check (channel in ('ai','human')),
  assigned_admin uuid references auth.users(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_user_updated_idx on public.support_tickets(user_id, updated_at desc);
create index support_tickets_admin_queue_idx on public.support_tickets(status, priority, last_message_at desc);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_type text not null check (sender_type in ('user','ai','admin','system')),
  body text not null check (char_length(trim(body)) between 1 and 12000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index support_messages_ticket_created_idx on public.support_messages(ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;

create policy "Customers and support admins read tickets" on public.support_tickets for select to authenticated
using (user_id = (select auth.uid()) or public.has_role((select auth.uid()), 'admin'::public.app_role) or public.has_role((select auth.uid()), 'super_admin'::public.app_role));
create policy "Customers create own support tickets" on public.support_tickets for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Customers update own support tickets" on public.support_tickets for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Support admins update tickets" on public.support_tickets for update to authenticated
using (public.has_role((select auth.uid()), 'admin'::public.app_role) or public.has_role((select auth.uid()), 'super_admin'::public.app_role))
with check (public.has_role((select auth.uid()), 'admin'::public.app_role) or public.has_role((select auth.uid()), 'super_admin'::public.app_role));

create policy "Customers and support admins read messages" on public.support_messages for select to authenticated
using (exists (select 1 from public.support_tickets t where t.id = ticket_id and (t.user_id = (select auth.uid()) or public.has_role((select auth.uid()), 'admin'::public.app_role) or public.has_role((select auth.uid()), 'super_admin'::public.app_role))));
create policy "Customers send messages to own tickets" on public.support_messages for insert to authenticated
with check (sender_type = 'user' and sender_id = (select auth.uid()) and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid())));
create policy "Support admins send replies" on public.support_messages for insert to authenticated
with check (sender_type = 'admin' and sender_id = (select auth.uid()) and (public.has_role((select auth.uid()), 'admin'::public.app_role) or public.has_role((select auth.uid()), 'super_admin'::public.app_role)));

create or replace function public.touch_support_ticket()
returns trigger language plpgsql security invoker set search_path = public
as $$
begin
 update public.support_tickets set last_message_at = new.created_at, updated_at = now() where id = new.ticket_id;
 return new;
end;
$$;
create trigger support_message_touch_ticket after insert on public.support_messages for each row execute function public.touch_support_ticket();

grant select, insert, update on public.support_tickets to authenticated;
grant select, insert on public.support_messages to authenticated;

do $$
begin
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='support_messages') then
  alter publication supabase_realtime add table public.support_messages;
 end if;
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='support_tickets') then
  alter publication supabase_realtime add table public.support_tickets;
 end if;
end $$;
