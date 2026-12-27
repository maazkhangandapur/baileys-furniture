-- Phase 6C.3: Grant SELECT on orders and order_items to service_role
-- to allow secure server-side customer order tracking lookups.

begin;

grant select on table public.orders to service_role;
grant select on table public.order_items to service_role;

commit;
