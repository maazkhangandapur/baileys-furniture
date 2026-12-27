-- Migration: 202611210001_orders_dispatched_status.sql
-- Description: Add 'dispatched' status to order lifecycle across check constraints and trigger functions.

begin;

-- 1. If public.order_status enum type exists, add 'dispatched' to it safely
do $$
begin
  if exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'order_status' and n.nspname = 'public'
  ) then
    alter type public.order_status add value if not exists 'dispatched';
  end if;
end;
$$;

-- 2. Update orders_status_check on public.orders
alter table public.orders
  drop constraint if exists orders_status_check;

alter table public.orders
  add constraint orders_status_check
  check (status in ('new', 'confirmed', 'dispatched', 'delivered', 'cancelled'));

-- 3. Update status checks on public.order_status_events
alter table public.order_status_events
  drop constraint if exists order_status_events_from_status_check;

alter table public.order_status_events
  add constraint order_status_events_from_status_check
  check (from_status is null or from_status in ('new', 'confirmed', 'dispatched', 'delivered', 'cancelled'));

alter table public.order_status_events
  drop constraint if exists order_status_events_to_status_check;

alter table public.order_status_events
  add constraint order_status_events_to_status_check
  check (to_status in ('new', 'confirmed', 'dispatched', 'delivered', 'cancelled'));

alter table public.order_status_events
  drop constraint if exists order_status_events_transition_shape_check;

alter table public.order_status_events
  add constraint order_status_events_transition_shape_check check (
    (from_status is null and to_status = 'new')
    or (from_status = 'new' and to_status in ('confirmed', 'cancelled'))
    or (from_status = 'confirmed' and to_status in ('dispatched', 'delivered', 'cancelled'))
    or (from_status = 'dispatched' and to_status in ('delivered', 'cancelled'))
  );

-- 4. Replace enforce_order_status_transition function to support 'dispatched'
create or replace function public.enforce_order_status_transition()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status = old.status then
    return new;
  end if;
  if (old.status = 'new' and new.status in ('confirmed', 'cancelled'))
    or (old.status = 'confirmed' and new.status in ('dispatched', 'delivered', 'cancelled'))
    or (old.status = 'dispatched' and new.status in ('delivered', 'cancelled')) then
    return new;
  end if;
  raise exception 'Invalid order status transition.' using errcode = '23514';
end;
$$;

commit;
