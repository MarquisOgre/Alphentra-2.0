-- Private support attachments and in-app notifications.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('support-attachments','support-attachments',false,10485760,array['image/png','image/jpeg','image/webp','application/pdf','text/plain','application/zip'])
on conflict (id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
create policy "Support users upload own ticket attachments" on storage.objects for insert to authenticated
with check (bucket_id='support-attachments' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Support users read own ticket attachments" on storage.objects for select to authenticated
using (bucket_id='support-attachments' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Ticket owners and admins read support attachments" on storage.objects for select to authenticated
using (bucket_id='support-attachments' and (
 exists(select 1 from public.support_tickets t where t.id::text=(storage.foldername(name))[2] and t.user_id=(select auth.uid()))
 or public.has_role((select auth.uid()),'admin'::public.app_role)
 or public.has_role((select auth.uid()),'super_admin'::public.app_role)
));
create table if not exists public.support_notifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 ticket_id uuid references public.support_tickets(id) on delete cascade,
 kind text not null check(kind in ('new_reply','ticket_assigned','ticket_status','ticket_created')),
 title text not null, body text not null, read_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists support_notifications_user_created_idx on public.support_notifications(user_id,created_at desc);
alter table public.support_notifications enable row level security;
create policy "Users read own support notifications" on public.support_notifications for select to authenticated using(user_id=(select auth.uid()));
create policy "Users mark own support notifications read" on public.support_notifications for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant select,update on public.support_notifications to authenticated;
create or replace function public.notify_support_message()
returns trigger language plpgsql security definer set search_path=public as $$
declare t public.support_tickets%rowtype;
begin
 select * into t from public.support_tickets where id=new.ticket_id;
 if not found then return new; end if;
 if new.sender_type in ('admin','ai') then
  insert into public.support_notifications(user_id,ticket_id,kind,title,body) values(t.user_id,t.id,'new_reply','New support reply',left(new.body,180));
 elsif new.sender_type='user' and t.assigned_admin is not null then
  insert into public.support_notifications(user_id,ticket_id,kind,title,body) values(t.assigned_admin,t.id,'new_reply','Customer replied',left(new.body,180));
 end if;
 return new;
end; $$;
drop trigger if exists support_message_notify on public.support_messages;
create trigger support_message_notify after insert on public.support_messages for each row execute function public.notify_support_message();
create or replace function public.notify_support_assignment()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.assigned_admin is distinct from old.assigned_admin and new.assigned_admin is not null then
  insert into public.support_notifications(user_id,ticket_id,kind,title,body) values(new.assigned_admin,new.id,'ticket_assigned','Support ticket assigned',left(new.subject,180));
 end if;
 if new.status is distinct from old.status then
  insert into public.support_notifications(user_id,ticket_id,kind,title,body) values(new.user_id,new.id,'ticket_status','Support ticket updated','Your ticket status is now '||replace(new.status,'_',' ')||'.');
 end if;
 return new;
end; $$;
drop trigger if exists support_ticket_notify on public.support_tickets;
create trigger support_ticket_notify after update on public.support_tickets for each row execute function public.notify_support_assignment();
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='support_notifications') then alter publication supabase_realtime add table public.support_notifications; end if;
end $$;