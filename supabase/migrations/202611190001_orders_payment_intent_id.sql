-- Add payment_intent_id column to orders table for Stripe reconciliation
alter table public.orders
  add column if not exists payment_intent_id text;

-- Index for fast webhook lookup
create index if not exists orders_payment_intent_id_idx
  on public.orders (payment_intent_id);
