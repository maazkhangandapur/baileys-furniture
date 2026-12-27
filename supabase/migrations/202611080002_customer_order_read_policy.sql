begin;

-- Enable authenticated customers to read their own orders and child items by matching email
create policy orders_customer_email_read
on public.orders for select
to authenticated
using (
  lower(customer_email) = lower(auth.jwt() ->> 'email')
);

create policy order_items_customer_email_read
on public.order_items for select
to authenticated
using (
  exists (
    select 1
    from public.orders
    where public.orders.id = public.order_items.order_id
      and lower(public.orders.customer_email) = lower(auth.jwt() ->> 'email')
  )
);

create policy order_item_configurations_customer_email_read
on public.order_item_configurations for select
to authenticated
using (
  exists (
    select 1
    from public.order_items
    join public.orders on public.orders.id = public.order_items.order_id
    where public.order_items.id = public.order_item_configurations.order_item_id
      and lower(public.orders.customer_email) = lower(auth.jwt() ->> 'email')
  )
);

commit;
