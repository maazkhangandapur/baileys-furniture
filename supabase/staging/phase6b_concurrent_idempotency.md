# Phase 6B two-session idempotency test (staging only)

This test is manual by design. Do not add it to an automated test command and
never run it against production. It requires two persistent `psql` sessions;
the Supabase Dashboard SQL editor does not guarantee that later runs reuse the
same database session.

The first session creates and commits one synthetic order. That order persists
until the targeted cleanup below is run. The second session must wait on the
unique idempotency constraint and then return `replayed`; it must not create a
second order.

Prerequisites: apply the Phase 6B migration, run `phase6b_fixture.sql`, and run
`../tests/orders_phase6b_runtime.sql` successfully. Keep
`ORDER_PLACEMENT_ENABLED=false`. Connect only to the disposable staging
database using a client that does not expose the password in command history.

## 1. Prepare both sessions

Run this setup block once in **each** of two `psql` sessions. It creates only a
session-local function and performs no persistent write.

```sql
\set ON_ERROR_STOP on

create or replace function pg_temp.phase6b_concurrency_snapshot()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'order'::text, jsonb_build_object(
      'customerFullName'::text, 'Phase 6B Concurrency Test'::text,
      'customerEmail'::text, 'phase6b-concurrency@example.test'::text,
      'customerMobile'::text, '+447000000002'::text,
      'deliveryAddressLine1'::text, '2 Test Street'::text,
      'deliveryAddressLine2'::text, null::text,
      'deliveryTownCity'::text, 'London'::text,
      'deliveryPostcode'::text, 'SW1A1AA'::text,
      'deliveryFloorNumber'::text, 0::integer,
      'deliveryHasSuitableWorkingLift'::text, false,
      'deliveryInstructions'::text, null::text,
      'merchandiseSubtotalPence'::text, price.price_pence,
      'floorHandlingChargePence'::text, 0::integer,
      'orderPaymentTotalPence'::text, price.price_pence,
      'assemblyTotalPence'::text, 0::integer
    ),
    'items'::text, jsonb_build_array(jsonb_build_object(
      'linePosition'::text, 0::integer,
      'productId'::text, product.id,
      'productCode'::text, product.product_code,
      'productName'::text, product.name,
      'quantity'::text, 1::integer,
      'basePriceSourceCode'::text, price.price_code,
      'basePriceLabel'::text, price.price_label,
      'baseUnitPricePence'::text, price.price_pence,
      'configuredUnitPricePence'::text, price.price_pence,
      'configuredProductSubtotalPence'::text, price.price_pence,
      'independentAddonsSubtotalPence'::text, 0::integer,
      'lineTotalPence'::text, price.price_pence,
      'configurations'::text, jsonb_build_array(),
      'adjustments'::text, jsonb_build_array(),
      'assembly'::text, null::jsonb
    ))
  )
  from public.products as product
  join public.product_prices as price on price.product_id = product.id
  where product.id = '6b000000-0000-4000-8000-000000000001'::uuid
    and product.product_code = 'BF-P998'::text
    and price.id = '6b000000-0000-4000-8000-000000000002'::uuid
    and price.price_code = 'BF-PR9998'::text;
$$;
```

## 2. Session A: create but do not commit yet

Run this complete block in Session A. It deliberately leaves the transaction
open. The assertion fails if this key was left behind by an earlier run.

```sql
begin isolation level read committed;
set local lock_timeout = '60s';

do $$
declare
  result record;
begin
  select * into strict result
  from public.create_cod_order(
    repeat('4'::text, 64)::text,
    repeat('5'::text, 64)::text,
    pg_temp.phase6b_concurrency_snapshot()::jsonb
  );
  if result.outcome <> 'created'::text then
    raise exception 'Session A expected created, received %.', result.outcome;
  end if;
end;
$$;

select 'STOP: leave Session A open; start Session B now.'::text as instruction;
```

## 3. Session B: prove that the retry waits

Run this block in Session B. It should remain blocked at `create_cod_order`.
While it is visibly waiting, return to Session A and run exactly `COMMIT;`.
Session B must then finish with `replayed` and commit without inserting a row.

```sql
begin isolation level read committed;
set local lock_timeout = '60s';
set local statement_timeout = '90s';

do $$
declare
  result record;
begin
  select * into strict result
  from public.create_cod_order(
    repeat('4'::text, 64)::text,
    repeat('5'::text, 64)::text,
    pg_temp.phase6b_concurrency_snapshot()::jsonb
  );
  if result.outcome <> 'replayed'::text then
    raise exception 'Session B expected replayed, received %.', result.outcome;
  end if;
end;
$$;

commit;
```

If Session B times out or errors, run `ROLLBACK;` in Session B. If Session A
has not yet committed, run `ROLLBACK;` there too; in that case no order
persists. Preserve the first error before retrying.

## 4. Read-only verification

This query is read-only. It must return one finalized order, one item, and one
initial status event.

```sql
select
  count(distinct orders.id) as order_count,
  count(distinct item.id) as item_count,
  count(distinct event.id) as event_count,
  bool_and(orders.snapshot_locked) as all_snapshots_locked
from public.orders as orders
join public.order_items as item on item.order_id = orders.id
join public.order_status_events as event on event.order_id = orders.id
where orders.idempotency_key_hash = repeat('4'::text, 64)::text
  and orders.request_fingerprint = repeat('5'::text, 64)::text
  and orders.customer_email = 'phase6b-concurrency@example.test'::text;
```

## 5. Targeted cleanup

This cleanup performs persistent deletes. Run it only from the elevated SQL
editor/administrative database role on disposable staging, with the public
feature still disabled and no other staging order work in progress. Replace
the confirmation placeholder in the editor copy. The literal is a deliberate
human acknowledgement only; it does **not** cryptographically identify or
verify the connected Supabase project.

The Phase 6A child rows are intentionally immutable, so a normal cascaded
delete is rejected by their protection triggers. The transaction below first
locks the six ledger tables, proves that the target is exactly the synthetic
concurrency order, transactionally disables only user triggers on child/history
tables, deletes exactly that one parent row through its existing foreign-key
cascades, and re-enables the triggers before commit. PostgreSQL DDL is
transactional: any error aborts the transaction and restores the trigger state.

```sql
begin;
set local lock_timeout = '15s';

create temporary table phase6b_cleanup_confirmation (
  operator_confirmed_project_name text not null
) on commit drop;
insert into phase6b_cleanup_confirmation (operator_confirmed_project_name)
values ('REPLACE_WITH_BAILEYS_ORDERS_STAGING');

lock table
  public.orders,
  public.order_items,
  public.order_item_configurations,
  public.order_item_adjustments,
  public.order_item_assembly,
  public.order_status_events
in access exclusive mode;

do $$
begin
  if (
    select confirmation.operator_confirmed_project_name
    from pg_temp.phase6b_cleanup_confirmation as confirmation
  ) <> 'baileys-orders-staging'::text then
    raise exception 'Replace the cleanup confirmation placeholder.';
  end if;

  if (
    select count(*)
    from public.orders as orders
    join public.order_items as item on item.order_id = orders.id
    where orders.idempotency_key_hash = repeat('4'::text, 64)::text
      and orders.request_fingerprint = repeat('5'::text, 64)::text
      and orders.customer_full_name = 'Phase 6B Concurrency Test'::text
      and orders.customer_email = 'phase6b-concurrency@example.test'::text
      and item.product_id = '6b000000-0000-4000-8000-000000000001'::uuid
      and item.product_code = 'BF-P998'::text
  ) <> 1::bigint then
    raise exception 'The exact single synthetic concurrency order was not found.';
  end if;
end;
$$;

alter table public.order_item_configurations disable trigger user;
alter table public.order_item_adjustments disable trigger user;
alter table public.order_item_assembly disable trigger user;
alter table public.order_items disable trigger user;
alter table public.order_status_events disable trigger user;

delete from public.orders as orders
where orders.idempotency_key_hash = repeat('4'::text, 64)::text
  and orders.request_fingerprint = repeat('5'::text, 64)::text
  and orders.customer_email = 'phase6b-concurrency@example.test'::text;

alter table public.order_item_configurations enable trigger user;
alter table public.order_item_adjustments enable trigger user;
alter table public.order_item_assembly enable trigger user;
alter table public.order_items enable trigger user;
alter table public.order_status_events enable trigger user;

do $$
begin
  if exists (
    select 1
    from public.orders as orders
    where orders.idempotency_key_hash = repeat('4'::text, 64)::text
  ) then
    raise exception 'The synthetic concurrency order was not removed.';
  end if;
end;
$$;

commit;
```

If cleanup fails, issue `ROLLBACK;` before reusing the session. Do not broaden
the `DELETE` predicate, truncate the ledger, or disable constraint triggers.
