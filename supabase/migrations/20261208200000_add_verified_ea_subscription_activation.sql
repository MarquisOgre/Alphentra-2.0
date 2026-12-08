-- Atomically mark a verified order as confirmed and activate its subscription.
-- Executable only by the Supabase service role; the edge function performs on-chain verification first.
create or replace function public.activate_ea_subscription_from_verified_payment(
  p_order_id uuid,
  p_transaction_hash text,
  p_verification_note text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order public.ea_subscription_orders%rowtype;
  v_subscription_id uuid;
  v_now timestamptz := now();
  v_expires timestamptz;
begin
  if p_transaction_hash !~ '^0x[a-fA-F0-9]{64}$' then
    raise exception 'Invalid transaction hash' using errcode = '22023';
  end if;

  select * into v_order
  from public.ea_subscription_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  if v_order.status not in ('pending_payment', 'pending_verification') then
    raise exception 'Order is not awaiting payment verification' using errcode = '55000';
  end if;

  if v_order.expires_at <= v_now then
    update public.ea_subscription_orders
      set status = 'expired', verification_note = 'Payment verification attempted after order expiry'
      where id = p_order_id;
    raise exception 'Order has expired' using errcode = '55000';
  end if;

  if v_order.payment_amount is null
     or v_order.payment_token_contract is null
     or v_order.wallet_address is null then
    raise exception 'Payment quote or wallet details are incomplete' using errcode = '55000';
  end if;

  update public.ea_subscription_orders
    set status = 'confirmed',
        transaction_hash = lower(p_transaction_hash),
        verified_at = v_now,
        submitted_at = coalesce(submitted_at, v_now),
        verification_note = left(coalesce(p_verification_note, 'On-chain payment verified'), 1000)
    where id = p_order_id;

  v_expires := case
    when v_order.plan_interval = 'annual' then v_now + interval '1 year'
    else v_now + interval '1 month'
  end;

  insert into public.ea_subscriptions (
    user_id, ea_id, order_id, plan_interval, status,
    starts_at, expires_at, auto_renew
  ) values (
    v_order.user_id, v_order.ea_id, v_order.id, v_order.plan_interval, 'active',
    v_now, v_expires, false
  )
  returning id into v_subscription_id;

  return jsonb_build_object(
    'order_id', p_order_id,
    'subscription_id', v_subscription_id,
    'status', 'active',
    'starts_at', v_now,
    'expires_at', v_expires
  );
end;
$$;

revoke all on function public.activate_ea_subscription_from_verified_payment(uuid, text, text) from public, anon, authenticated;
grant execute on function public.activate_ea_subscription_from_verified_payment(uuid, text, text) to service_role;
