-- Align EA subscription orders with the platform's accepted payment assets.
-- Existing pending BNB rows are retained for audit; new orders must use ALPH or USDT.
alter table public.ea_subscription_orders
  drop constraint if exists ea_subscription_orders_payment_asset_check;
alter table public.ea_subscription_orders
  add constraint ea_subscription_orders_payment_asset_check
  check (payment_asset in ('ALPH','USDT'));
alter table public.ea_subscription_orders
  add column if not exists payment_amount numeric,
  add column if not exists payment_token_contract text;
alter table public.ea_subscription_orders
  drop constraint if exists ea_subscription_orders_payment_amount_check;
alter table public.ea_subscription_orders
  add constraint ea_subscription_orders_payment_amount_check
  check (payment_amount is null or payment_amount > 0);
alter table public.ea_subscription_orders
  drop constraint if exists ea_subscription_orders_payment_token_contract_check;
alter table public.ea_subscription_orders
  add constraint ea_subscription_orders_payment_token_contract_check
  check (payment_token_contract is null or payment_token_contract ~ '^0x[a-fA-F0-9]{40}$');
