-- Migration: 202612060001_hot_lookup_indexes.sql
-- Description: Add hot-path database lookup indexes for customer email queries,
--              admin order status sorting, and product-level order item joins.

begin;

create index if not exists orders_customer_email_lower_created_at_idx
  on public.orders (lower(customer_email), created_at desc);

create index if not exists orders_status_created_at_idx
  on public.orders (status, created_at desc);

create index if not exists order_items_product_id_idx
  on public.order_items (product_id);

commit;
