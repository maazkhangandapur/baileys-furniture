-- PostgreSQL runtime verification for the additive Phase 6B migration.
--
-- Run only after supabase/staging/phase6b_fixture.sql on the disposable
-- staging project. Run this complete file in one session with stop-on-error.
-- A successful run reaches ROLLBACK, so order, limiter, and temporary deny-rule
-- rows do not persist; identity sequence values can retain harmless gaps.
-- After any assertion failure, explicitly ROLLBACK before reusing a session.

begin;

do $$
declare
  protected_table text;
  database_role text;
  table_privilege text;
begin
  if to_regprocedure('public.check_delivery_postcode(text)') is null
    or to_regprocedure(
      'public.consume_order_submission_rate_limit(text[],integer,integer)'
    ) is null
    or to_regprocedure('public.create_cod_order(text,text,jsonb)') is null then
    raise exception 'An exact required PostgreSQL function signature is missing.';
  end if;

  if public.check_delivery_postcode('SW1A1AA'::text) is distinct from 'eligible'::text then
    raise exception 'The staging fixture does not make SW1A1AA eligible.';
  end if;

  if not exists (
    select 1
    from public.products as product
    join public.product_prices as price on price.product_id = product.id
    where product.id = '6b000000-0000-4000-8000-000000000001'::uuid
      and product.product_code = 'BF-P998'::text
      and product.name = 'Phase 6B COD Runtime Product'::text
      and product.availability = 'available'::text
      and product.cod_eligible
      and price.id = '6b000000-0000-4000-8000-000000000002'::uuid
      and price.price_code = 'BF-PR9998'::text
      and price.price_label = 'Synthetic staging base price'::text
      and price.price_pence = 25000::integer
      and price.currency_code = 'GBP'::text
  ) then
    raise exception 'The exact synthetic Phase 6B catalogue fixture is missing.';
  end if;

  if not exists (
    select 1
    from public.products as product
    where product.id = '6a000000-0000-4000-8000-000000000002'::uuid
      and product.product_code = 'BF-P999'::text
      and product.availability = 'out_of_stock'::text
  ) then
    raise exception 'The preserved unavailable BF-P999 fixture is missing.';
  end if;

  foreach database_role in array array[
    'anon'::text,
    'authenticated'::text,
    'service_role'::text
  ] loop
    if not exists (
      select 1
      from pg_catalog.pg_roles as role_record
      where role_record.rolname = database_role
    ) then
      raise exception 'Required Supabase role % is missing.', database_role;
    end if;
  end loop;

  if has_function_privilege(
    'anon'::text,
    'public.create_cod_order(text,text,jsonb)'::regprocedure,
    'EXECUTE'::text
  ) or has_function_privilege(
    'authenticated'::text,
    'public.create_cod_order(text,text,jsonb)'::regprocedure,
    'EXECUTE'::text
  ) or not has_function_privilege(
    'service_role'::text,
    'public.create_cod_order(text,text,jsonb)'::regprocedure,
    'EXECUTE'::text
  ) then
    raise exception 'create_cod_order has unexpected execution privileges.';
  end if;

  if has_function_privilege(
    'anon'::text,
    'public.consume_order_submission_rate_limit(text[],integer,integer)'::regprocedure,
    'EXECUTE'::text
  ) or has_function_privilege(
    'authenticated'::text,
    'public.consume_order_submission_rate_limit(text[],integer,integer)'::regprocedure,
    'EXECUTE'::text
  ) or not has_function_privilege(
    'service_role'::text,
    'public.consume_order_submission_rate_limit(text[],integer,integer)'::regprocedure,
    'EXECUTE'::text
  ) then
    raise exception 'Rate limiter has unexpected execution privileges.';
  end if;

  if not (
    select relation.relrowsecurity
    from pg_catalog.pg_class as relation
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname = 'public'::name
      and relation.relname = 'order_submission_rate_limits'::name
  ) then
    raise exception 'RLS is not enabled on the private rate-limit table.';
  end if;

  foreach database_role in array array[
    'anon'::text,
    'authenticated'::text,
    'service_role'::text
  ] loop
    foreach table_privilege in array array[
      'SELECT'::text,
      'INSERT'::text,
      'UPDATE'::text,
      'DELETE'::text,
      'TRUNCATE'::text,
      'REFERENCES'::text,
      'TRIGGER'::text
    ] loop
      if has_table_privilege(
        database_role,
        'public.order_submission_rate_limits'::regclass,
        table_privilege
      ) then
        raise exception '% has unexpected % on the rate-limit table.',
          database_role, table_privilege;
      end if;
    end loop;
  end loop;

  foreach protected_table in array array[
    'orders'::text,
    'order_items'::text,
    'order_item_configurations'::text,
    'order_item_adjustments'::text,
    'order_item_assembly'::text,
    'order_status_events'::text
  ] loop
    foreach table_privilege in array array[
      'INSERT'::text,
      'UPDATE'::text,
      'DELETE'::text,
      'TRUNCATE'::text,
      'REFERENCES'::text,
      'TRIGGER'::text
    ] loop
      if has_table_privilege(
        'anon'::text,
        ('public.' || protected_table)::regclass,
        table_privilege
      ) or has_table_privilege(
        'authenticated'::text,
        ('public.' || protected_table)::regclass,
        table_privilege
      ) or has_table_privilege(
        'service_role'::text,
        ('public.' || protected_table)::regclass,
        table_privilege
      ) then
        raise exception 'A runtime role has direct % on public.%.',
          table_privilege, protected_table;
      end if;
    end loop;

    if has_table_privilege(
      'anon'::text,
      ('public.' || protected_table)::regclass,
      'SELECT'::text
    ) or has_table_privilege(
      'service_role'::text,
      ('public.' || protected_table)::regclass,
      'SELECT'::text
    ) then
      raise exception 'anon or service_role can directly read public.%.', protected_table;
    end if;
  end loop;

  if has_sequence_privilege(
    'service_role'::text,
    'public.order_status_events_id_seq'::regclass,
    'USAGE'::text
  ) or has_sequence_privilege(
    'service_role'::text,
    'public.order_status_events_id_seq'::regclass,
    'SELECT'::text
  ) or has_sequence_privilege(
    'service_role'::text,
    'public.order_status_events_id_seq'::regclass,
    'UPDATE'::text
  ) then
    raise exception 'service_role can directly use the order event sequence.';
  end if;
end;
$$;

create function pg_temp.phase6b_snapshot(p_header_delta integer default 0)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  catalogue_product record;
begin
  select
    product.id,
    product.product_code,
    product.name,
    price.price_code,
    price.price_label,
    price.price_pence
    into strict catalogue_product
    from public.products as product
    join public.product_prices as price on price.product_id = product.id
    where product.id = '6b000000-0000-4000-8000-000000000001'::uuid
      and product.product_code = 'BF-P998'::text
      and price.id = '6b000000-0000-4000-8000-000000000002'::uuid
      and price.price_code = 'BF-PR9998'::text;

  return jsonb_build_object(
    'order'::text, jsonb_build_object(
      'customerFullName'::text, 'Rollback Phase 6B Test'::text,
      'customerEmail'::text, 'phase6b-runtime@example.test'::text,
      'customerMobile'::text, '+447000000001'::text,
      'deliveryAddressLine1'::text, '1 Test Street'::text,
      'deliveryAddressLine2'::text, null::text,
      'deliveryTownCity'::text, 'London'::text,
      'deliveryPostcode'::text, 'SW1A1AA'::text,
      'deliveryFloorNumber'::text, 0::integer,
      'deliveryHasSuitableWorkingLift'::text, false,
      'deliveryInstructions'::text, null::text,
      'merchandiseSubtotalPence'::text,
        catalogue_product.price_pence + p_header_delta,
      'floorHandlingChargePence'::text, 0::integer,
      'orderPaymentTotalPence'::text,
        catalogue_product.price_pence + p_header_delta,
      'assemblyTotalPence'::text, 0::integer
    ),
    'items'::text, jsonb_build_array(
      jsonb_build_object(
        'linePosition'::text, 0::integer,
        'productId'::text, catalogue_product.id,
        'productCode'::text, catalogue_product.product_code,
        'productName'::text, catalogue_product.name,
        'quantity'::text, 1::integer,
        'basePriceSourceCode'::text, catalogue_product.price_code,
        'basePriceLabel'::text, catalogue_product.price_label,
        'baseUnitPricePence'::text, catalogue_product.price_pence,
        'configuredUnitPricePence'::text, catalogue_product.price_pence,
        'configuredProductSubtotalPence'::text, catalogue_product.price_pence,
        'independentAddonsSubtotalPence'::text, 0::integer,
        'lineTotalPence'::text, catalogue_product.price_pence,
        'configurations'::text, jsonb_build_array(),
        'adjustments'::text, jsonb_build_array(),
        'assembly'::text, null::jsonb
      )
    )
  );
end;
$$;

do $$
declare
  first_result record;
  replay_result record;
  expected_total integer;
  idempotency_conflict_rejected boolean := false;
  invalid_snapshot_rejected boolean := false;
begin
  expected_total := (
    pg_temp.phase6b_snapshot(0::integer) -> 'order'::text
      ->> 'orderPaymentTotalPence'::text
  )::integer;

  select * into strict first_result
  from public.create_cod_order(
    repeat('a'::text, 64)::text,
    repeat('b'::text, 64)::text,
    pg_temp.phase6b_snapshot(0::integer)::jsonb
  );

  if first_result.outcome <> 'created'::text
    or first_result.status <> 'new'::text
    or first_result.order_payment_total_pence <> expected_total
    or first_result.assembly_total_pence <> 0::integer
    or first_result.order_reference
      !~ '^BF-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$'::text then
    raise exception 'A valid COD snapshot did not return a safe confirmation.';
  end if;

  if (
    select count(*)
    from public.orders as orders
    where orders.idempotency_key_hash = repeat('a'::text, 64)::text
      and orders.status = 'new'::text
      and orders.payment_method = 'cash_on_delivery'::text
      and orders.payment_state = 'pending_collection'::text
      and orders.snapshot_locked
  ) <> 1::bigint then
    raise exception 'The valid COD snapshot did not create one finalized order.';
  end if;

  select * into strict replay_result
  from public.create_cod_order(
    repeat('a'::text, 64)::text,
    repeat('b'::text, 64)::text,
    pg_temp.phase6b_snapshot(0::integer)::jsonb
  );

  if replay_result.outcome <> 'replayed'::text
    or replay_result.order_reference <> first_result.order_reference
    or (
      select count(*)
      from public.orders as orders
      where orders.idempotency_key_hash = repeat('a'::text, 64)::text
    ) <> 1::bigint then
    raise exception 'A same-payload retry created or returned the wrong order.';
  end if;

  begin
    perform public.create_cod_order(
      repeat('a'::text, 64)::text,
      repeat('c'::text, 64)::text,
      pg_temp.phase6b_snapshot(0::integer)::jsonb
    );
  exception when sqlstate 'PT409' then
    idempotency_conflict_rejected := true;
  end;
  if not idempotency_conflict_rejected then
    raise exception 'A reused idempotency key accepted a changed fingerprint.';
  end if;

  begin
    perform public.create_cod_order(
      repeat('d'::text, 64)::text,
      repeat('e'::text, 64)::text,
      pg_temp.phase6b_snapshot(1::integer)::jsonb
    );
  exception when check_violation then
    invalid_snapshot_rejected := true;
  end;
  if not invalid_snapshot_rejected then
    raise exception 'An inconsistent financial snapshot was accepted.';
  end if;
  if exists (
    select 1
    from public.orders as orders
    where orders.idempotency_key_hash = repeat('d'::text, 64)::text
  ) then
    raise exception 'Atomic rollback left a partial invalid order.';
  end if;
end;
$$;

do $$
declare
  assembly_snapshot jsonb := pg_temp.phase6b_snapshot(0::integer);
  invalid_assembly_snapshot jsonb;
  floor_snapshot jsonb := pg_temp.phase6b_snapshot(0::integer);
  result record;
  rejected boolean := false;
begin
  assembly_snapshot := jsonb_set(assembly_snapshot, '{order,deliveryFloorNumber}'::text[], to_jsonb(2::integer));
  assembly_snapshot := jsonb_set(assembly_snapshot, '{order,floorHandlingChargePence}'::text[], to_jsonb(2000::integer));
  assembly_snapshot := jsonb_set(assembly_snapshot, '{order,orderPaymentTotalPence}'::text[], to_jsonb(27000::integer));
  assembly_snapshot := jsonb_set(assembly_snapshot, '{order,assemblyTotalPence}'::text[], to_jsonb(4000::integer));
  assembly_snapshot := jsonb_set(
    assembly_snapshot,
    '{items,0,assembly}'::text[],
    jsonb_build_object(
      'label'::text, 'Bed assembly'::text,
      'unitChargePence'::text, 4000::integer,
      'quantity'::text, 1::integer,
      'totalChargePence'::text, 4000::integer,
      'paymentTiming'::text, 'pay_technician_after_completion'::text
    )
  );

  select * into strict result
  from public.create_cod_order(
    repeat('1'::text, 64)::text,
    repeat('2'::text, 64)::text,
    assembly_snapshot::jsonb
  );
  if result.outcome <> 'created'::text
    or result.order_payment_total_pence <> 27000::integer
    or result.assembly_total_pence <> 4000::integer
    or not exists (
      select 1
      from public.orders as orders
      join public.order_items as item on item.order_id = orders.id
      join public.order_item_assembly as assembly on assembly.order_item_id = item.id
      where orders.idempotency_key_hash = repeat('1'::text, 64)::text
        and orders.delivery_floor_number = 2::smallint
        and orders.floor_handling_charge_pence = 2000::integer
        and assembly.quantity = item.quantity
        and assembly.total_charge_pence = 4000::integer
    ) then
    raise exception 'Valid floor handling or assembly integrity was not preserved.';
  end if;

  floor_snapshot := jsonb_set(floor_snapshot, '{order,deliveryFloorNumber}'::text[], to_jsonb(1::integer));
  begin
    perform public.create_cod_order(
      repeat('3'::text, 64)::text,
      repeat('4'::text, 64)::text,
      floor_snapshot::jsonb
    );
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then
    raise exception 'An invalid floor charge was accepted.';
  end if;

  rejected := false;
  invalid_assembly_snapshot := jsonb_set(assembly_snapshot, '{order,assemblyTotalPence}'::text[], to_jsonb(8000::integer));
  invalid_assembly_snapshot := jsonb_set(invalid_assembly_snapshot, '{items,0,assembly,quantity}'::text[], to_jsonb(2::integer));
  invalid_assembly_snapshot := jsonb_set(invalid_assembly_snapshot, '{items,0,assembly,totalChargePence}'::text[], to_jsonb(8000::integer));
  begin
    perform public.create_cod_order(
      repeat('5'::text, 64)::text,
      repeat('6'::text, 64)::text,
      invalid_assembly_snapshot::jsonb
    );
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then
    raise exception 'An assembly quantity inconsistent with its item was accepted.';
  end if;

  if exists (
    select 1
    from public.orders as orders
    where orders.idempotency_key_hash in (
      repeat('3'::text, 64)::text,
      repeat('5'::text, 64)::text
    )
  ) then
    raise exception 'A rejected floor or assembly snapshot left a partial order.';
  end if;
end;
$$;

do $$
declare
  valid_configured_snapshot jsonb := pg_temp.phase6b_snapshot(0::integer);
  configuration_snapshot jsonb := pg_temp.phase6b_snapshot(0::integer);
  addon_snapshot jsonb := pg_temp.phase6b_snapshot(0::integer);
  unavailable_snapshot jsonb := pg_temp.phase6b_snapshot(0::integer);
  result record;
  rejected boolean := false;
begin
  -- These catalogue rows exist only inside the outer rollback transaction.
  -- They exercise the successful option/value and add-on source paths without
  -- making the persistent staging fixture larger than one simple product.
  insert into public.product_options (
    id,
    option_group_code,
    product_id,
    product_model,
    option_kind,
    group_name,
    display_order,
    creates_separate_url,
    raw_configuration_source,
    implementation_rule
  ) values (
    '6b000000-0000-4000-8000-000000000010'::uuid,
    'BF-OG9998'::text,
    '6b000000-0000-4000-8000-000000000001'::uuid,
    'Add-ons only'::text,
    'ADDON'::text,
    'Synthetic Runtime Add-on'::text,
    1::smallint,
    false,
    'Synthetic rollback-only configuration.'::text,
    'Runtime validation only.'::text
  );
  insert into public.product_option_values (
    id,
    option_group_id,
    value_key,
    label,
    display_order,
    is_active
  ) values (
    '6b000000-0000-4000-8000-000000000011'::uuid,
    '6b000000-0000-4000-8000-000000000010'::uuid,
    'synthetic_runtime_addon'::text,
    'Synthetic Runtime Add-on'::text,
    1::smallint,
    true
  );
  insert into public.bed_addons (
    id,
    addon_price_code,
    addon_group,
    target_product_id,
    linked_product_id,
    option_name,
    option_detail,
    size,
    price_pence,
    currency_code,
    notes
  ) values (
    '6b000000-0000-4000-8000-000000000012'::uuid,
    'BF-BA9998'::text,
    'Luxury Ottoman Storage'::text,
    '6b000000-0000-4000-8000-000000000001'::uuid,
    null::uuid,
    'Synthetic Runtime Add-on'::text,
    null::text,
    null::text,
    100::integer,
    'GBP'::text,
    'Rollback-only Phase 6B source validation.'::text
  );

  valid_configured_snapshot := jsonb_set(
    valid_configured_snapshot,
    '{items,0,configurations}'::text[],
    jsonb_build_array(jsonb_build_object(
      'displayOrder'::text, 1::integer,
      'optionGroupId'::text, '6b000000-0000-4000-8000-000000000010'::uuid,
      'optionGroupCode'::text, 'BF-OG9998'::text,
      'optionGroupLabel'::text, 'Synthetic Runtime Add-on'::text,
      'optionValueId'::text, '6b000000-0000-4000-8000-000000000011'::uuid,
      'optionValueKey'::text, 'synthetic_runtime_addon'::text,
      'optionValueLabel'::text, 'Synthetic Runtime Add-on'::text,
      'selectedQuantity'::text, null::integer
    ))
  );
  valid_configured_snapshot := jsonb_set(valid_configured_snapshot, '{order,merchandiseSubtotalPence}'::text[], to_jsonb(25100::integer));
  valid_configured_snapshot := jsonb_set(valid_configured_snapshot, '{order,orderPaymentTotalPence}'::text[], to_jsonb(25100::integer));
  valid_configured_snapshot := jsonb_set(valid_configured_snapshot, '{items,0,configuredUnitPricePence}'::text[], to_jsonb(25100::integer));
  valid_configured_snapshot := jsonb_set(valid_configured_snapshot, '{items,0,configuredProductSubtotalPence}'::text[], to_jsonb(25100::integer));
  valid_configured_snapshot := jsonb_set(valid_configured_snapshot, '{items,0,lineTotalPence}'::text[], to_jsonb(25100::integer));
  valid_configured_snapshot := jsonb_set(
    valid_configured_snapshot,
    '{items,0,adjustments}'::text[],
    jsonb_build_array(jsonb_build_object(
      'adjustmentKind'::text, 'bed_addon'::text,
      'sourceCode'::text, 'BF-BA9998'::text,
      'label'::text, 'Synthetic Runtime Add-on'::text,
      'scope'::text, 'product_unit'::text,
      'optionValueId'::text, null::uuid,
      'relatedProductId'::text, null::uuid,
      'unitAmountPence'::text, 100::integer,
      'quantity'::text, 1::integer,
      'totalAmountPence'::text, 100::integer
    ))
  );
  select * into strict result
  from public.create_cod_order(
    repeat('6'::text, 64)::text,
    repeat('7'::text, 64)::text,
    valid_configured_snapshot::jsonb
  );
  if result.outcome <> 'created'::text
    or not exists (
      select 1
      from public.orders as orders
      join public.order_items as item on item.order_id = orders.id
      join public.order_item_configurations as configuration
        on configuration.order_item_id = item.id
      join public.order_item_adjustments as adjustment
        on adjustment.order_item_id = item.id
      where orders.idempotency_key_hash = repeat('6'::text, 64)::text
        and configuration.option_group_code = 'BF-OG9998'::text
        and configuration.option_value_key = 'synthetic_runtime_addon'::text
        and adjustment.source_code = 'BF-BA9998'::text
        and adjustment.total_amount_pence = 100::integer
    ) then
    raise exception 'A valid configuration and add-on source was not persisted.';
  end if;

  configuration_snapshot := jsonb_set(
    configuration_snapshot,
    '{items,0,configurations}'::text[],
    jsonb_build_array(jsonb_build_object(
      'displayOrder'::text, 1::integer,
      'optionGroupId'::text, '70000000-0000-4000-8000-000000000001'::uuid,
      'optionGroupCode'::text, 'BF-OG9999'::text,
      'optionGroupLabel'::text, 'Synthetic invalid group'::text,
      'optionValueId'::text, '70000000-0000-4000-8000-000000000002'::uuid,
      'optionValueKey'::text, 'invalid_value'::text,
      'optionValueLabel'::text, 'Synthetic invalid value'::text,
      'selectedQuantity'::text, null::integer
    ))
  );
  begin
    perform public.create_cod_order(
      repeat('7'::text, 64)::text,
      repeat('8'::text, 64)::text,
      configuration_snapshot::jsonb
    );
  exception when sqlstate 'PT409' then
    rejected := true;
  end;
  if not rejected then
    raise exception 'A nonexistent product configuration was accepted.';
  end if;

  addon_snapshot := jsonb_set(addon_snapshot, '{order,merchandiseSubtotalPence}'::text[], to_jsonb(25100::integer));
  addon_snapshot := jsonb_set(addon_snapshot, '{order,orderPaymentTotalPence}'::text[], to_jsonb(25100::integer));
  addon_snapshot := jsonb_set(addon_snapshot, '{items,0,configuredUnitPricePence}'::text[], to_jsonb(25100::integer));
  addon_snapshot := jsonb_set(addon_snapshot, '{items,0,configuredProductSubtotalPence}'::text[], to_jsonb(25100::integer));
  addon_snapshot := jsonb_set(addon_snapshot, '{items,0,lineTotalPence}'::text[], to_jsonb(25100::integer));
  addon_snapshot := jsonb_set(
    addon_snapshot,
    '{items,0,adjustments}'::text[],
    jsonb_build_array(jsonb_build_object(
      'adjustmentKind'::text, 'bed_addon'::text,
      'sourceCode'::text, 'BF-BA9999'::text,
      'label'::text, 'Synthetic invalid add-on'::text,
      'scope'::text, 'product_unit'::text,
      'optionValueId'::text, null::uuid,
      'relatedProductId'::text, null::uuid,
      'unitAmountPence'::text, 100::integer,
      'quantity'::text, 1::integer,
      'totalAmountPence'::text, 100::integer
    ))
  );
  rejected := false;
  begin
    perform public.create_cod_order(
      repeat('9'::text, 64)::text,
      repeat('0'::text, 64)::text,
      addon_snapshot::jsonb
    );
  exception when sqlstate 'PT409' then
    rejected := true;
  end;
  if not rejected then
    raise exception 'A nonexistent add-on price source was accepted.';
  end if;

  unavailable_snapshot := jsonb_set(unavailable_snapshot, '{items,0,productId}'::text[], to_jsonb('6a000000-0000-4000-8000-000000000002'::uuid));
  unavailable_snapshot := jsonb_set(unavailable_snapshot, '{items,0,productCode}'::text[], to_jsonb('BF-P999'::text));
  unavailable_snapshot := jsonb_set(unavailable_snapshot, '{items,0,productName}'::text[], to_jsonb('Phase 6A Runtime Product'::text));
  rejected := false;
  begin
    perform public.create_cod_order(
      repeat('b'::text, 64)::text,
      repeat('c'::text, 64)::text,
      unavailable_snapshot::jsonb
    );
  exception when sqlstate 'PT409' then
    rejected := true;
  end;
  if not rejected then
    raise exception 'An unavailable product was accepted.';
  end if;

  if exists (
    select 1
    from public.orders as orders
    where orders.idempotency_key_hash in (
      repeat('7'::text, 64)::text,
      repeat('9'::text, 64)::text,
      repeat('b'::text, 64)::text
    )
  ) then
    raise exception 'Catalogue rejection left a partial order.';
  end if;
end;
$$;

do $$
declare
  owner_id uuid;
  rejected boolean := false;
begin
  select owner.user_id into strict owner_id
  from public.delivery_zone_admins as owner;
  perform set_config('request.jwt.claim.sub', owner_id::text, true);

  insert into public.delivery_zone_rules (
    id, match_type, normalized_pattern, decision, enabled, description, notes
  ) values (
    '6b000000-0000-4000-8000-000000000099'::uuid,
    'full_postcode'::text,
    'SW1A1AA'::text,
    'deny'::text,
    true,
    'Temporary Phase 6B rollback denial'::text,
    'Rolled back by the runtime test.'::text
  );

  begin
    perform public.create_cod_order(
      repeat('c'::text, 64)::text,
      repeat('d'::text, 64)::text,
      pg_temp.phase6b_snapshot(0::integer)::jsonb
    );
  exception when sqlstate 'PT409' then
    rejected := true;
  end;
  if not rejected then
    raise exception 'A delivery-denied postcode was accepted.';
  end if;
  if exists (
    select 1
    from public.orders as orders
    where orders.idempotency_key_hash = repeat('c'::text, 64)::text
  ) then
    raise exception 'Delivery denial left a partial order.';
  end if;

  delete from public.delivery_zone_rules as delivery_rule
  where delivery_rule.id = '6b000000-0000-4000-8000-000000000099'::uuid;
  if public.check_delivery_postcode('SW1A1AA'::text) is distinct from 'eligible'::text then
    raise exception 'The temporary denial was not removed inside the test.';
  end if;
end;
$$;

do $$
declare
  first_allowed boolean;
  second_allowed boolean;
  third_allowed boolean;
  first_updated_at timestamptz;
  third_updated_at timestamptz;
  invalid_input_rejected boolean := false;
begin
  select result.allowed into strict first_allowed
  from public.consume_order_submission_rate_limit(
    array[repeat('e'::text, 64)]::text[], 2::integer, 60::integer
  ) as result;
  select limiter.updated_at into strict first_updated_at
  from public.order_submission_rate_limits as limiter
  where limiter.key_hash = repeat('e'::text, 64)::text;

  select result.allowed into strict second_allowed
  from public.consume_order_submission_rate_limit(
    array[repeat('e'::text, 64)]::text[], 2::integer, 60::integer
  ) as result;
  select result.allowed into strict third_allowed
  from public.consume_order_submission_rate_limit(
    array[repeat('e'::text, 64)]::text[], 2::integer, 60::integer
  ) as result;
  select limiter.updated_at into strict third_updated_at
  from public.order_submission_rate_limits as limiter
  where limiter.key_hash = repeat('e'::text, 64)::text;

  if not first_allowed or not second_allowed or third_allowed
    or third_updated_at < first_updated_at
    or (
      select limiter.request_count
      from public.order_submission_rate_limits as limiter
      where limiter.key_hash = repeat('e'::text, 64)::text
    ) <> 2::integer then
    raise exception 'Distributed rate-limit counters did not enforce the limit.';
  end if;

  select result.allowed into strict first_allowed
  from public.consume_order_submission_rate_limit(
    array[repeat('f'::text, 64), repeat('a'::text, 64)]::text[],
    1::integer,
    60::integer
  ) as result;
  select result.allowed into strict second_allowed
  from public.consume_order_submission_rate_limit(
    array[repeat('a'::text, 64), repeat('f'::text, 64)]::text[],
    1::integer,
    60::integer
  ) as result;
  if not first_allowed or second_allowed then
    raise exception 'Multi-key rate limiting was not order independent.';
  end if;

  insert into public.order_submission_rate_limits (
    key_hash, window_started_at, request_count, updated_at
  ) values (
    repeat('1'::text, 64)::text,
    clock_timestamp() - interval '8 days',
    99::integer,
    clock_timestamp() - interval '8 days'
  );
  select result.allowed into strict first_allowed
  from public.consume_order_submission_rate_limit(
    array[repeat('1'::text, 64)]::text[], 1::integer, 60::integer
  ) as result;
  if not first_allowed or not exists (
    select 1
    from public.order_submission_rate_limits as limiter
    where limiter.key_hash = repeat('1'::text, 64)::text
      and limiter.request_count = 1::integer
      and limiter.updated_at >= limiter.window_started_at
      and limiter.window_started_at > clock_timestamp() - interval '1 minute'
  ) then
    raise exception 'An expired limiter window did not reset monotonically.';
  end if;

  insert into public.order_submission_rate_limits (
    key_hash, window_started_at, request_count, updated_at
  ) values (
    repeat('2'::text, 64)::text,
    clock_timestamp() - interval '8 days',
    1::integer,
    clock_timestamp() - interval '8 days'
  );
  perform public.consume_order_submission_rate_limit(
    array[repeat('3'::text, 64)]::text[], 2::integer, 60::integer
  );
  if exists (
    select 1
    from public.order_submission_rate_limits as limiter
    where limiter.key_hash = repeat('2'::text, 64)::text
  ) then
    raise exception 'Bounded stale limiter cleanup did not remove an unlocked row.';
  end if;

  begin
    perform public.consume_order_submission_rate_limit(
      array['not-a-hash'::text]::text[], 2::integer, 60::integer
    );
  exception when invalid_parameter_value then
    invalid_input_rejected := true;
  end;
  if not invalid_input_rejected then
    raise exception 'Invalid limiter input was accepted.';
  end if;
end;
$$;

rollback;
