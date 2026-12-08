-- Admin-managed ALPH reference price for checkout quotes.
alter table public.platform_settings
  add column if not exists alph_usd_price numeric(20,8) not null default 0.10;

alter table public.platform_settings
  drop constraint if exists platform_settings_alph_usd_price_check;

alter table public.platform_settings
  add constraint platform_settings_alph_usd_price_check check (alph_usd_price > 0);

update public.platform_settings
set alph_usd_price = 0.10
where id = 'payments' and alph_usd_price is null;
