alter table public.ea_products add column if not exists submission_details jsonb not null default '{}'::jsonb;
alter table public.marketplace_products add column if not exists submission_details jsonb not null default '{}'::jsonb;
