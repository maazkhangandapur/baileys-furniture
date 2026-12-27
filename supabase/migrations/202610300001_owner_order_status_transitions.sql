-- Phase 6C.2: Enable order status transitions for authenticated delivery-zone owners.
-- Column-limited to 'status' only. All financial snapshots and customer details
-- remain strictly protected by the orders_protect_snapshot trigger.

begin;

-- 1. Grant column-limited UPDATE on status to authenticated and service_role
grant update (status) on table public.orders to authenticated, service_role;

-- 2. Create RLS update policy for authenticated owners
drop policy if exists orders_owner_update on public.orders;

create policy orders_owner_update
on public.orders for update
to authenticated
using (public.is_delivery_zone_owner())
with check (public.is_delivery_zone_owner());

-- 3. Provide an authoritative owner status transition RPC
create or replace function public.transition_order_status(
  p_order_id uuid,
  p_next_status public.order_status
)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_status public.order_status;
begin
  if not public.is_delivery_zone_owner() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  select status into v_current_status
  from public.orders
  where id = p_order_id;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- PostgreSQL triggers enforce:
  -- - valid transitions (orders_enforce_status_transition)
  -- - audit logging (orders_record_status_event)
  -- - snapshot immutability (orders_protect_snapshot)
  update public.orders
  set status = p_next_status
  where id = p_order_id;

  return p_next_status;
end;
$$;

grant execute on function public.transition_order_status(uuid, public.order_status)
to authenticated, service_role;

commit;
