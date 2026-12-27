-- Migration: 202612050002_admin_card_order_refund.sql
-- Description: Provide an owner-authorized SECURITY DEFINER RPC to atomically
--              transition a cancelled card order to cancelled + refunded after
--              Stripe refund creation succeeds.

begin;

create or replace function public.cancel_and_refund_card_order(
  p_order_id uuid
)
returns table (
  order_id uuid,
  status text,
  payment_state text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
    and not public.is_delivery_zone_owner() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  select
    orders.id,
    orders.status,
    orders.payment_method,
    orders.payment_state
  into v_order
  from public.orders as orders
  where orders.id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_order.status not in ('new', 'confirmed', 'dispatched') then
    raise exception 'Invalid order status transition.' using errcode = '23514';
  end if;

  if v_order.payment_method not in ('card', 'online') then
    raise exception 'ORDER_NOT_CARD_PAYMENT' using errcode = '22023';
  end if;

  update public.orders
  set
    status = 'cancelled',
    payment_state = 'refunded',
    updated_at = now()
  where orders.id = p_order_id;

  return query select p_order_id, 'cancelled'::text, 'refunded'::text;
end;
$$;

revoke all on function public.cancel_and_refund_card_order(uuid) from public, anon;
grant execute on function public.cancel_and_refund_card_order(uuid) to authenticated, service_role;

commit;
