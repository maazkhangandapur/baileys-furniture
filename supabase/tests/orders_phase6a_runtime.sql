-- PostgreSQL runtime verification for Phase 6A.
--
-- Run ONLY against a disposable local or staging database after applying the
-- earlier migrations and 202610130003_orders_foundation.sql. The target must
-- have a non-empty catalogue, one real auth.users identity in
-- public.delivery_zone_admins, Supabase's anon/authenticated roles, and a test
-- runner permitted to SET ROLE to them.
--
-- Run the complete file in one session with stop-on-error enabled. A successful
-- run reaches the final ROLLBACK, so no order rows or temporary objects
-- persist. PostgreSQL sequence nextval() calls are non-transactional, so the
-- disposable order_status_events identity sequence can retain harmless gaps.
-- If an assertion aborts the batch first, the transaction is left aborted and
-- cannot commit; explicitly ROLLBACK before reusing an interactive connection.
-- Never run this script in production.

begin;

do $$
declare
  protected_table text;
  protected_function text;
begin
  foreach protected_table in array array[
    'orders',
    'order_items',
    'order_item_configurations',
    'order_item_adjustments',
    'order_item_assembly',
    'order_status_events'
  ] loop
    if not coalesce(
      (
        select relation.relrowsecurity
        from pg_catalog.pg_class as relation
        join pg_catalog.pg_namespace as namespace
          on namespace.oid = relation.relnamespace
        where namespace.nspname = 'public'
          and relation.relname = protected_table
      ),
      false
    ) then
      raise exception 'RLS is not enabled on public.%', protected_table;
    end if;
    if has_table_privilege('anon', 'public.' || protected_table, 'SELECT')
      or has_table_privilege('anon', 'public.' || protected_table, 'INSERT')
      or has_table_privilege('anon', 'public.' || protected_table, 'UPDATE')
      or has_table_privilege('anon', 'public.' || protected_table, 'DELETE')
      or has_table_privilege('authenticated', 'public.' || protected_table, 'INSERT')
      or has_table_privilege('authenticated', 'public.' || protected_table, 'UPDATE')
      or has_table_privilege('authenticated', 'public.' || protected_table, 'DELETE') then
      raise exception 'Unexpected API privilege on public.%', protected_table;
    end if;
  end loop;

  if (
    select count(*)
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = any(array[
        'orders',
        'order_items',
        'order_item_configurations',
        'order_item_adjustments',
        'order_item_assembly',
        'order_status_events'
      ])
      and cmd = 'SELECT'
      and roles = array['authenticated']::name[]
      and qual like '%is_delivery_zone_owner%'
  ) <> 6 then
    raise exception 'Every order table must have exactly one owner-read policy.';
  end if;

  foreach protected_function in array array[
    'set_order_updated_at',
    'enforce_order_status_transition',
    'record_order_status_event',
    'protect_order_snapshot',
    'protect_order_child_snapshot',
    'protect_order_status_event',
    'assert_order_item_snapshot_totals',
    'assert_order_snapshot_totals'
  ] loop
    if has_function_privilege('anon', 'public.' || protected_function || '()', 'EXECUTE')
      or has_function_privilege('authenticated', 'public.' || protected_function || '()', 'EXECUTE') then
      raise exception 'Unexpected API execute privilege on public.%()', protected_function;
    end if;
    if not exists (
      select 1
      from pg_catalog.pg_proc as procedure
      join pg_catalog.pg_namespace as namespace
        on namespace.oid = procedure.pronamespace
      cross join lateral unnest(coalesce(procedure.proconfig, array[]::text[])) as setting
      where namespace.nspname = 'public'
        and procedure.proname = protected_function
        and setting in ('search_path=', 'search_path=""')
    ) then
      raise exception 'Function public.%() does not have an empty fixed search_path.', protected_function;
    end if;
  end loop;

  if exists (
    select 1
    from pg_catalog.pg_proc as procedure
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'public'
      and procedure.proname = any(array[
        'set_order_updated_at',
        'enforce_order_status_transition',
        'record_order_status_event',
        'protect_order_snapshot',
        'protect_order_child_snapshot',
        'protect_order_status_event',
        'assert_order_item_snapshot_totals',
        'assert_order_snapshot_totals'
      ])
      and procedure.prosecdef is distinct from (
        procedure.proname in (
          'record_order_status_event',
          'protect_order_child_snapshot',
          'assert_order_item_snapshot_totals',
          'assert_order_snapshot_totals'
        )
      )
  ) then
    raise exception 'Order trigger functions have unexpected security modes.';
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint as constraint_record
    join pg_catalog.pg_index as index_record
      on index_record.indexrelid = constraint_record.conindid
    where constraint_record.conrelid = 'public.order_item_adjustments'::regclass
      and constraint_record.conname = 'order_item_adjustments_item_source_key'
      and index_record.indnullsnotdistinct
  ) then
    raise exception 'Adjustment uniqueness does not use NULLS NOT DISTINCT.';
  end if;

  if has_sequence_privilege(
    'anon',
    'public.order_status_events_id_seq',
    'USAGE'
  ) or has_sequence_privilege(
    'authenticated',
    'public.order_status_events_id_seq',
    'USAGE'
  ) then
    raise exception 'Unexpected API privilege on the status event sequence.';
  end if;
end;
$$;

create temporary table runtime_order_context (
  product_id uuid not null,
  product_code text not null
) on commit drop;

insert into runtime_order_context (product_id, product_code)
select product.id, product.product_code
from public.products as product
order by product.product_code
limit 1;

do $$
begin
  if not exists (select 1 from runtime_order_context) then
    raise exception 'Runtime order tests require the existing catalogue import.';
  end if;
  if not exists (select 1 from public.delivery_zone_admins) then
    raise exception 'Runtime authorization tests require a configured disposable owner.';
  end if;
  if exists (
    select 1
    from public.delivery_zone_admins
    where user_id = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
  ) then
    raise exception 'The synthetic non-owner identity is configured as an owner.';
  end if;
end;
$$;

create function pg_temp.create_runtime_order(
  p_marker text,
  p_merchandise integer,
  p_assembly integer,
  p_requirement text default 'cod_eligible',
  p_floor smallint default 0,
  p_has_lift boolean default false,
  p_floor_charge integer default 0
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  created_order_id uuid;
begin
  insert into public.orders (
    idempotency_key_hash,
    request_fingerprint,
    payment_requirement,
    payment_method,
    payment_state,
    customer_full_name,
    customer_email,
    customer_mobile,
    delivery_address_line_1,
    delivery_town_city,
    delivery_postcode,
    delivery_floor_number,
    delivery_has_suitable_working_lift,
    merchandise_subtotal_pence,
    floor_handling_charge_pence,
    order_payment_total_pence,
    assembly_total_pence
  ) values (
    repeat(p_marker, 64),
    repeat(p_marker, 64),
    p_requirement,
    case when p_requirement = 'cod_eligible' then 'cash_on_delivery' else 'online' end,
    case when p_requirement = 'cod_eligible' then 'pending_collection' else 'pending_gateway' end,
    'Rollback Runtime Test ' || p_marker,
    'runtime-' || p_marker || '@example.test',
    '+447000000001',
    '1 Test Street',
    'London',
    'SW1A1AA',
    p_floor,
    p_has_lift,
    p_merchandise,
    p_floor_charge,
    p_merchandise + p_floor_charge,
    p_assembly
  ) returning id into created_order_id;
  return created_order_id;
end;
$$;

create function pg_temp.create_runtime_item(
  p_order_id uuid,
  p_line_position smallint,
  p_cod_eligible boolean,
  p_base_unit integer,
  p_configured_unit integer,
  p_quantity smallint,
  p_independent integer
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  created_item_id uuid;
  catalogue_product_id uuid;
  catalogue_product_code text;
begin
  select context.product_id, context.product_code
    into catalogue_product_id, catalogue_product_code
    from pg_temp.runtime_order_context as context;

  insert into public.order_items (
    order_id,
    line_position,
    product_id,
    product_code,
    product_name,
    quantity,
    cod_eligible_at_order,
    base_price_source_code,
    base_price_label,
    base_unit_price_pence,
    configured_unit_price_pence,
    configured_product_subtotal_pence,
    independent_addons_subtotal_pence,
    line_total_pence
  ) values (
    p_order_id,
    p_line_position,
    catalogue_product_id,
    catalogue_product_code,
    'Rollback Runtime Product',
    p_quantity,
    p_cod_eligible,
    'RUNTIME-BASE-' || p_line_position,
    'Runtime base price',
    p_base_unit,
    p_configured_unit,
    p_configured_unit * p_quantity,
    p_independent,
    p_configured_unit * p_quantity + p_independent
  ) returning id into created_item_id;
  return created_item_id;
end;
$$;

create temporary table runtime_valid_snapshot (
  order_id uuid not null,
  item_id uuid not null,
  order_reference text not null
) on commit drop;

do $$
declare
  valid_order_id uuid;
  valid_item_id uuid;
  valid_reference text;
begin
  valid_order_id := pg_temp.create_runtime_order('1', 27000, 4000);
  valid_item_id := pg_temp.create_runtime_item(
    valid_order_id, 0::smallint, true, 10000, 11000, 2::smallint, 5000
  );

  insert into public.order_item_configurations (
    order_item_id, display_order, option_group_id, option_group_code,
    option_group_label, option_value_id, option_value_key, option_value_label
  ) values (
    valid_item_id, 1, '10000000-0000-4000-8000-000000000001',
    'RUNTIME-GROUP', 'Runtime option',
    '20000000-0000-4000-8000-000000000001', 'runtime_value', 'Runtime value'
  );

  insert into public.order_item_adjustments (
    order_item_id, adjustment_kind, source_code, label, scope,
    option_value_id, unit_amount_pence, quantity, total_amount_pence
  ) values
    (
      valid_item_id, 'bed_addon', 'RUNTIME-PRODUCT-ADJUSTMENT',
      'Runtime product-unit adjustment', 'product_unit', null, 1000, 2, 2000
    ),
    (
      valid_item_id, 'wardrobe_addon', 'RUNTIME-INDEPENDENT-ADJUSTMENT',
      'Runtime independent adjustment', 'independent',
      '30000000-0000-4000-8000-000000000001', 5000, 1, 5000
    );

  insert into public.order_item_assembly (
    order_item_id, label, unit_charge_pence, quantity, total_charge_pence
  ) values (valid_item_id, 'Runtime assembly', 2000, 2, 4000);

  set constraints all immediate;

  select orders.order_reference
    into valid_reference
    from public.orders as orders
    where orders.id = valid_order_id
      and orders.snapshot_locked;
  if valid_reference is null
    or valid_reference !~ '^BF-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$' then
    raise exception 'Valid order snapshot did not finalize with a valid reference.';
  end if;
  if (
    select orders.order_payment_total_pence
    from public.orders as orders
    where orders.id = valid_order_id
  ) <> 27000 then
    raise exception 'Assembly entered the website order-payment total.';
  end if;

  insert into runtime_valid_snapshot (order_id, item_id, order_reference)
  values (valid_order_id, valid_item_id, valid_reference);
  set constraints all deferred;
end;
$$;

-- Both nullable and non-null adjustment business identifiers must deduplicate.
do $$
declare
  duplicate_order_id uuid;
  duplicate_item_id uuid;
  null_duplicate_rejected boolean := false;
  value_duplicate_rejected boolean := false;
begin
  duplicate_order_id := pg_temp.create_runtime_order('2', 12000, 0);
  duplicate_item_id := pg_temp.create_runtime_item(
    duplicate_order_id, 0::smallint, true, 10000, 11000, 1::smallint, 1000
  );

  insert into public.order_item_adjustments (
    order_item_id, adjustment_kind, source_code, label, scope,
    option_value_id, unit_amount_pence, quantity, total_amount_pence
  ) values (
    duplicate_item_id, 'bed_addon', 'NULL-DUPLICATE', 'Null identifier',
    'product_unit', null, 1000, 1, 1000
  );
  begin
    insert into public.order_item_adjustments (
      order_item_id, adjustment_kind, source_code, label, scope,
      option_value_id, unit_amount_pence, quantity, total_amount_pence
    ) values (
      duplicate_item_id, 'bed_addon', 'NULL-DUPLICATE', 'Null identifier',
      'product_unit', null, 1000, 1, 1000
    );
  exception when unique_violation then
    null_duplicate_rejected := true;
  end;

  insert into public.order_item_adjustments (
    order_item_id, adjustment_kind, source_code, label, scope,
    option_value_id, unit_amount_pence, quantity, total_amount_pence
  ) values (
    duplicate_item_id, 'wardrobe_addon', 'VALUE-DUPLICATE', 'Value identifier',
    'independent', '40000000-0000-4000-8000-000000000001', 1000, 1, 1000
  );
  begin
    insert into public.order_item_adjustments (
      order_item_id, adjustment_kind, source_code, label, scope,
      option_value_id, unit_amount_pence, quantity, total_amount_pence
    ) values (
      duplicate_item_id, 'wardrobe_addon', 'VALUE-DUPLICATE', 'Value identifier',
      'independent', '40000000-0000-4000-8000-000000000001', 1000, 1, 1000
    );
  exception when unique_violation then
    value_duplicate_rejected := true;
  end;

  if not null_duplicate_rejected or not value_duplicate_rejected then
    raise exception 'Duplicate adjustment protection failed.';
  end if;
  set constraints all immediate;
  set constraints all deferred;
end;
$$;

-- A duplicate request key is a database conflict, including concurrent races.
do $$
declare
  duplicate_rejected boolean := false;
begin
  begin
    perform pg_temp.create_runtime_order('1', 10000, 0);
  exception when unique_violation then
    duplicate_rejected := true;
  end;
  if not duplicate_rejected then
    raise exception 'Duplicate idempotency key was accepted.';
  end if;
end;
$$;

-- Partial or arithmetically inconsistent snapshots must fail when deferred
-- constraints are made immediate. Every failing subtransaction is rolled back.
do $$
declare
  invalid_order_id uuid;
  invalid_item_id uuid;
  rejected boolean;
begin
  rejected := false;
  begin
    invalid_order_id := pg_temp.create_runtime_order('3', 10000, 0);
    set constraints all immediate;
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'Header-only order was accepted.'; end if;
  set constraints all deferred;

  rejected := false;
  begin
    invalid_order_id := pg_temp.create_runtime_order('4', 11000, 0);
    invalid_item_id := pg_temp.create_runtime_item(
      invalid_order_id, 0::smallint, true, 10000, 11000, 1::smallint, 0
    );
    set constraints all immediate;
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'Missing product-unit adjustment was accepted.'; end if;
  set constraints all deferred;

  rejected := false;
  begin
    invalid_order_id := pg_temp.create_runtime_order('5', 15000, 0);
    invalid_item_id := pg_temp.create_runtime_item(
      invalid_order_id, 0::smallint, true, 10000, 10000, 1::smallint, 5000
    );
    set constraints all immediate;
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'Missing independent adjustment was accepted.'; end if;
  set constraints all deferred;

  rejected := false;
  begin
    invalid_order_id := pg_temp.create_runtime_order('6', 11000, 0);
    invalid_item_id := pg_temp.create_runtime_item(
      invalid_order_id, 0::smallint, true, 10000, 10000, 1::smallint, 0
    );
    set constraints all immediate;
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'Wrong merchandise header total was accepted.'; end if;
  set constraints all deferred;

  rejected := false;
  begin
    invalid_order_id := pg_temp.create_runtime_order('7', 10000, 2000);
    invalid_item_id := pg_temp.create_runtime_item(
      invalid_order_id, 0::smallint, true, 10000, 10000, 1::smallint, 0
    );
    set constraints all immediate;
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'Missing assembly snapshot was accepted.'; end if;
  set constraints all deferred;

  rejected := false;
  begin
    invalid_order_id := pg_temp.create_runtime_order('c', 20000, 4000);
    invalid_item_id := pg_temp.create_runtime_item(
      invalid_order_id, 0::smallint, true, 10000, 10000, 2::smallint, 0
    );
    insert into public.order_item_assembly (
      order_item_id, label, unit_charge_pence, quantity, total_charge_pence
    ) values (
      invalid_item_id, 'Partial runtime assembly', 4000, 1, 4000
    );
    set constraints all immediate;
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'Partial assembly quantity was accepted.'; end if;
  set constraints all deferred;

  rejected := false;
  begin
    perform pg_temp.create_runtime_order(
      '8', 10000, 0, 'cod_eligible', 2::smallint, false, 1000
    );
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'Incorrect floor charge was accepted.'; end if;
  set constraints all deferred;
end;
$$;

-- COD is derived from every item: either direction of a header/item mismatch
-- fails, while a genuinely mixed basket is valid only as advance-payment-only.
do $$
declare
  test_order_id uuid;
  test_item_id uuid;
  rejected boolean;
begin
  rejected := false;
  begin
    test_order_id := pg_temp.create_runtime_order('9', 10000, 0, 'cod_eligible');
    test_item_id := pg_temp.create_runtime_item(
      test_order_id, 0::smallint, false, 10000, 10000, 1::smallint, 0
    );
    set constraints all immediate;
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'COD order accepted an advance-only item.'; end if;
  set constraints all deferred;

  rejected := false;
  begin
    test_order_id := pg_temp.create_runtime_order('a', 10000, 0, 'advance_payment_required');
    test_item_id := pg_temp.create_runtime_item(
      test_order_id, 0::smallint, true, 10000, 10000, 1::smallint, 0
    );
    set constraints all immediate;
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then raise exception 'All-COD basket accepted an advance-only header.'; end if;
  set constraints all deferred;

  test_order_id := pg_temp.create_runtime_order('b', 20000, 0, 'advance_payment_required');
  perform pg_temp.create_runtime_item(
    test_order_id, 0::smallint, true, 10000, 10000, 1::smallint, 0
  );
  perform pg_temp.create_runtime_item(
    test_order_id, 1::smallint, false, 10000, 10000, 1::smallint, 0
  );
  set constraints all immediate;
  if not (
    select orders.snapshot_locked
    from public.orders as orders
    where orders.id = test_order_id
  ) then
    raise exception 'Valid mixed-basket advance snapshot did not finalize.';
  end if;
  set constraints all deferred;
end;
$$;

-- Finalized customer, product and financial snapshots are immutable. Status
-- can follow the agreed workflow and still appends an audit event.
do $$
declare
  valid_order_id uuid;
  valid_item_id uuid;
  another_order_id uuid;
  rejected boolean;
begin
  select snapshot.order_id, snapshot.item_id
    into valid_order_id, valid_item_id
    from runtime_valid_snapshot as snapshot;
  select orders.id
    into another_order_id
    from public.orders as orders
    where orders.id <> valid_order_id
      and orders.snapshot_locked
    order by orders.created_at
    limit 1;

  rejected := false;
  begin
    update public.orders set customer_full_name = 'Changed' where id = valid_order_id;
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'Customer snapshot update was accepted.'; end if;

  rejected := false;
  begin
    update public.order_items set line_total_pence = line_total_pence + 1 where id = valid_item_id;
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'Item financial update was accepted.'; end if;

  rejected := false;
  begin
    update public.order_items set order_id = another_order_id where id = valid_item_id;
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'Item parent reassignment was accepted.'; end if;

  rejected := false;
  begin
    delete from public.order_item_adjustments
      where id = (
        select adjustment.id
        from public.order_item_adjustments as adjustment
        where adjustment.order_item_id = valid_item_id
        order by adjustment.id
        limit 1
      );
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'Adjustment deletion was accepted.'; end if;

  rejected := false;
  begin
    insert into public.order_item_configurations (
      order_item_id, display_order, option_group_id, option_group_code,
      option_group_label, option_value_id, option_value_key, option_value_label
    ) values (
      valid_item_id, 2, '50000000-0000-4000-8000-000000000001', 'LATE-GROUP',
      'Late group', '60000000-0000-4000-8000-000000000001', 'late', 'Late'
    );
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'Late snapshot row was accepted.'; end if;

  update public.orders set status = 'confirmed' where id = valid_order_id;
  if (
    select count(*)
    from public.order_status_events as event
    where event.order_id = valid_order_id
  ) <> 2 then
    raise exception 'Valid status transition was not audited exactly once.';
  end if;

  rejected := false;
  begin
    update public.orders set status = 'new' where id = valid_order_id;
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'Invalid status reversal was accepted.'; end if;

  rejected := false;
  begin
    update public.order_status_events
      set note = 'Tampered'
      where order_id = valid_order_id;
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'Status history mutation was accepted.'; end if;
end;
$$;

-- Anonymous callers must receive privilege errors, not merely empty RLS
-- results, for both reads and writes on the private ledger.
select set_config(
  'request.jwt.claim.sub',
  'ffffffff-ffff-4fff-8fff-ffffffffffff',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"ffffffff-ffff-4fff-8fff-ffffffffffff","role":"anon"}',
  true
);
set local role anon;
do $$
declare
  protected_table text;
  read_denied boolean;
  insert_denied boolean := false;
begin
  foreach protected_table in array array[
    'orders',
    'order_items',
    'order_item_configurations',
    'order_item_adjustments',
    'order_item_assembly',
    'order_status_events'
  ] loop
    read_denied := false;
    begin
      execute format(
        'select exists(select 1 from public.%I)',
        protected_table
      );
    exception when insufficient_privilege then
      read_denied := true;
    end;
    if not read_denied then
      raise exception 'Anonymous SELECT was not denied on public.%', protected_table;
    end if;
  end loop;

  begin
    insert into public.orders default values;
  exception when insufficient_privilege then
    insert_denied := true;
  end;
  if not insert_denied then
    raise exception 'Anonymous INSERT was not denied on public.orders.';
  end if;
end;
$$;
reset role;

-- A synthetic authenticated non-owner can issue SELECT but RLS must return no
-- private rows from any ledger table; table grants must still deny mutation.
select set_config(
  'request.jwt.claim.sub',
  'ffffffff-ffff-4fff-8fff-ffffffffffff',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"ffffffff-ffff-4fff-8fff-ffffffffffff","role":"authenticated"}',
  true
);
set local role authenticated;
do $$
declare
  protected_table text;
  rows_visible boolean;
  update_denied boolean := false;
begin
  foreach protected_table in array array[
    'orders',
    'order_items',
    'order_item_configurations',
    'order_item_adjustments',
    'order_item_assembly',
    'order_status_events'
  ] loop
    execute format(
      'select exists(select 1 from public.%I)',
      protected_table
    ) into rows_visible;
    if rows_visible then
      raise exception 'A non-owner can read private rows from public.%', protected_table;
    end if;
  end loop;

  begin
    update public.orders set status = status;
  exception when insufficient_privilege then
    update_denied := true;
  end;
  if not update_denied then
    raise exception 'Authenticated non-owner UPDATE was not denied.';
  end if;
end;
$$;
reset role;

-- A real allowlisted disposable owner must see rows through each RLS policy,
-- while the Phase 6A table grants still deny that owner any mutation.
select set_config(
  'runtime.owner_id',
  (select owner.user_id::text from public.delivery_zone_admins as owner limit 1),
  true
);
select set_config(
  'request.jwt.claim.sub',
  current_setting('runtime.owner_id'),
  true
);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', current_setting('runtime.owner_id'),
    'role', 'authenticated'
  )::text,
  true
);
set local role authenticated;
do $$
declare
  protected_table text;
  rows_visible boolean;
  update_denied boolean := false;
begin
  foreach protected_table in array array[
    'orders',
    'order_items',
    'order_item_configurations',
    'order_item_adjustments',
    'order_item_assembly',
    'order_status_events'
  ] loop
    execute format(
      'select exists(select 1 from public.%I)',
      protected_table
    ) into rows_visible;
    if not rows_visible then
      raise exception 'The configured owner cannot read public.%', protected_table;
    end if;
  end loop;

  begin
    update public.orders set status = status;
  exception when insufficient_privilege then
    update_denied := true;
  end;
  if not update_denied then
    raise exception 'The owner unexpectedly has Phase 6A UPDATE access.';
  end if;
end;
$$;
reset role;

rollback;
