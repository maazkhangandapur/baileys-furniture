-- Migration: 202611280001_stripe_card_order_reconciliation.sql
-- Description: Enable atomic Stripe card payment order placement, unique payment intent constraint, and safe webhook reconciliation RPCs.

begin;

-- 1. Ensure payment_intent_id column exists with unique index preventing duplicate orders for the same Stripe payment
alter table public.orders
  add column if not exists payment_intent_id text;

drop index if exists public.orders_payment_intent_id_idx;

create unique index if not exists orders_payment_intent_id_uidx
  on public.orders (payment_intent_id)
  where payment_intent_id is not null;

-- 2. Update orders payment method and combination checks to permit 'card' payment method
alter table public.orders
  drop constraint if exists orders_payment_method_check;

alter table public.orders
  add constraint orders_payment_method_check
  check (payment_method in ('cash_on_delivery', 'online', 'card'));

alter table public.orders
  drop constraint if exists orders_payment_combination_check;

alter table public.orders
  add constraint orders_payment_combination_check check (
    (
      payment_requirement in ('cod_eligible', 'advance_payment_required')
      and payment_method = 'cash_on_delivery'
      and payment_state in ('pending_collection', 'paid', 'refunded')
    )
    or (
      payment_requirement in ('cod_eligible', 'advance_payment_required')
      and payment_method in ('online', 'card')
      and payment_state in ('pending_gateway', 'paid', 'failed', 'refunded')
    )
  );

-- 3. Update order status transition event check to allow initial insert with 'confirmed' status
alter table public.order_status_events
  drop constraint if exists order_status_events_transition_shape_check;

alter table public.order_status_events
  add constraint order_status_events_transition_shape_check check (
    (from_status is null and to_status in ('new', 'confirmed'))
    or (from_status = 'new' and to_status in ('confirmed', 'cancelled'))
    or (from_status = 'confirmed' and to_status in ('dispatched', 'delivered', 'cancelled'))
    or (from_status = 'dispatched' and to_status in ('delivered', 'cancelled'))
  );

-- 4. Atomically create a card-paid order with verified payment intent
create or replace function public.create_card_order(
  p_idempotency_key_hash text,
  p_request_fingerprint text,
  p_snapshot jsonb,
  p_payment_intent_id text
)
returns table (
  outcome text,
  order_reference text,
  status text,
  order_payment_total_pence integer,
  assembly_total_pence integer,
  order_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_order_id uuid;
  created_order_reference text;
  created_order_total integer;
  created_assembly_total integer;
  existing_order record;
  item_snapshot jsonb;
  configuration_snapshot jsonb;
  adjustment_snapshot jsonb;
  assembly_snapshot jsonb;
  created_item_id uuid;
  reference_attempt smallint;
  failed_constraint text;
  snapshot_order jsonb;
begin
  if p_idempotency_key_hash is null
    or p_idempotency_key_hash !~ '^[0-9a-f]{64}$'
    or p_request_fingerprint is null
    or p_request_fingerprint !~ '^[0-9a-f]{64}$'
    or p_payment_intent_id is null
    or p_payment_intent_id !~ '^pi_[a-zA-Z0-9]+$'
    or p_snapshot is null
    or octet_length(p_snapshot::text) > 262144 then
    raise exception 'ORDER_SNAPSHOT_INVALID' using errcode = '22023';
  end if;

  if jsonb_typeof(p_snapshot) is distinct from 'object'
    or jsonb_typeof(p_snapshot -> 'order') is distinct from 'object'
    or jsonb_typeof(p_snapshot -> 'items') is distinct from 'array' then
    raise exception 'ORDER_SNAPSHOT_INVALID' using errcode = '22023';
  end if;

  if jsonb_array_length(p_snapshot -> 'items') not between 1 and 25 then
    raise exception 'ORDER_SNAPSHOT_INVALID' using errcode = '22023';
  end if;

  snapshot_order := p_snapshot -> 'order';

  -- Check if this payment intent was already recorded
  select
    orders.id,
    orders.request_fingerprint,
    orders.order_reference,
    orders.status,
    orders.order_payment_total_pence,
    orders.assembly_total_pence,
    orders.snapshot_locked
  into existing_order
  from public.orders as orders
  where orders.payment_intent_id = p_payment_intent_id;

  if existing_order.id is not null then
    return query select
      'replayed'::text,
      existing_order.order_reference::text,
      existing_order.status::text,
      existing_order.order_payment_total_pence::integer,
      existing_order.assembly_total_pence::integer,
      existing_order.id::uuid;
    return;
  end if;

  -- The unique idempotency constraint serializes concurrent retries.
  for reference_attempt in 1..5 loop
    begin
      insert into public.orders (
        idempotency_key_hash,
        request_fingerprint,
        status,
        payment_requirement,
        payment_method,
        payment_state,
        payment_intent_id,
        currency_code,
        customer_full_name,
        customer_email,
        customer_mobile,
        delivery_address_line_1,
        delivery_address_line_2,
        delivery_town_city,
        delivery_postcode,
        delivery_floor_number,
        delivery_has_suitable_working_lift,
        delivery_instructions,
        merchandise_subtotal_pence,
        delivery_charge_pence,
        floor_handling_charge_pence,
        order_payment_total_pence,
        assembly_total_pence
      ) values (
        p_idempotency_key_hash,
        p_request_fingerprint,
        'confirmed',
        coalesce(snapshot_order ->> 'paymentRequirement', 'cod_eligible'),
        'card',
        'paid',
        p_payment_intent_id,
        'GBP',
        snapshot_order ->> 'customerFullName',
        snapshot_order ->> 'customerEmail',
        snapshot_order ->> 'customerMobile',
        snapshot_order ->> 'deliveryAddressLine1',
        nullif(snapshot_order ->> 'deliveryAddressLine2', ''),
        snapshot_order ->> 'deliveryTownCity',
        snapshot_order ->> 'deliveryPostcode',
        (snapshot_order ->> 'deliveryFloorNumber')::smallint,
        (snapshot_order ->> 'deliveryHasSuitableWorkingLift')::boolean,
        nullif(snapshot_order ->> 'deliveryInstructions', ''),
        (snapshot_order ->> 'merchandiseSubtotalPence')::integer,
        0,
        (snapshot_order ->> 'floorHandlingChargePence')::integer,
        (snapshot_order ->> 'orderPaymentTotalPence')::integer,
        (snapshot_order ->> 'assemblyTotalPence')::integer
      )
      returning
        orders.id,
        orders.order_reference,
        orders.order_payment_total_pence,
        orders.assembly_total_pence
      into
        created_order_id,
        created_order_reference,
        created_order_total,
        created_assembly_total;
      exit;
    exception when unique_violation then
      get stacked diagnostics failed_constraint = constraint_name;

      if failed_constraint = 'orders_idempotency_key_hash_key' or failed_constraint = 'orders_payment_intent_id_uidx' then
        select
          orders.id,
          orders.request_fingerprint,
          orders.order_reference,
          orders.status,
          orders.order_payment_total_pence,
          orders.assembly_total_pence,
          orders.snapshot_locked
        into existing_order
        from public.orders as orders
        where orders.idempotency_key_hash = p_idempotency_key_hash
           or orders.payment_intent_id = p_payment_intent_id;

        if existing_order.request_fingerprint is distinct from p_request_fingerprint and failed_constraint = 'orders_idempotency_key_hash_key' then
          raise exception 'ORDER_IDEMPOTENCY_CONFLICT' using errcode = 'PT409';
        end if;
        if not coalesce(existing_order.snapshot_locked, false) then
          raise exception 'ORDER_REPLAY_UNAVAILABLE' using errcode = 'PT503';
        end if;

        return query select
          'replayed'::text,
          existing_order.order_reference::text,
          existing_order.status::text,
          existing_order.order_payment_total_pence::integer,
          existing_order.assembly_total_pence::integer,
          existing_order.id::uuid;
        return;
      end if;

      if failed_constraint <> 'orders_order_reference_key' then
        raise;
      end if;
    end;
  end loop;

  if created_order_id is null then
    raise exception 'ORDER_REFERENCE_UNAVAILABLE' using errcode = 'PT503';
  end if;

  lock table public.delivery_zone_rules in share mode;

  if public.check_delivery_postcode(
      snapshot_order ->> 'deliveryPostcode'
    ) is distinct from 'eligible' then
    raise exception 'ORDER_DELIVERY_CHANGED' using errcode = 'PT409';
  end if;

  for item_snapshot in
    select item.value
    from jsonb_array_elements(p_snapshot -> 'items') with ordinality as item(value, position)
    order by item.position
  loop
    perform 1
    from public.products as product
    where product.id = (item_snapshot ->> 'productId')::uuid
      and product.product_code = item_snapshot ->> 'productCode'
      and product.name = item_snapshot ->> 'productName'
      and product.availability = 'available'
    for share;
    if not found then
      raise exception 'ORDER_CATALOGUE_CHANGED' using errcode = 'PT409';
    end if;

    perform 1
    from public.product_prices as price
    where price.product_id = (item_snapshot ->> 'productId')::uuid
      and price.price_code = item_snapshot ->> 'basePriceSourceCode'
      and price.price_label = item_snapshot ->> 'basePriceLabel'
      and price.price_pence = (item_snapshot ->> 'baseUnitPricePence')::integer
      and price.currency_code = 'GBP'
    for share;
    if not found then
      raise exception 'ORDER_CATALOGUE_CHANGED' using errcode = 'PT409';
    end if;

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
      created_order_id,
      (item_snapshot ->> 'linePosition')::smallint,
      (item_snapshot ->> 'productId')::uuid,
      item_snapshot ->> 'productCode',
      item_snapshot ->> 'productName',
      (item_snapshot ->> 'quantity')::smallint,
      coalesce((item_snapshot ->> 'codEligibleAtOrder')::boolean, true),
      item_snapshot ->> 'basePriceSourceCode',
      item_snapshot ->> 'basePriceLabel',
      (item_snapshot ->> 'baseUnitPricePence')::integer,
      (item_snapshot ->> 'configuredUnitPricePence')::integer,
      (item_snapshot ->> 'configuredProductSubtotalPence')::integer,
      (item_snapshot ->> 'independentAddonsSubtotalPence')::integer,
      (item_snapshot ->> 'lineTotalPence')::integer
    ) returning id into created_item_id;

    if jsonb_typeof(item_snapshot -> 'configurations') is distinct from 'array'
      or jsonb_typeof(item_snapshot -> 'adjustments') is distinct from 'array' then
      raise exception 'ORDER_SNAPSHOT_INVALID' using errcode = '22023';
    end if;

    for configuration_snapshot in
      select configuration.value
      from jsonb_array_elements(item_snapshot -> 'configurations') as configuration(value)
    loop
      perform 1
      from public.product_options as option_group
      join public.product_option_values as option_value
        on option_value.option_group_id = option_group.id
      where option_group.id = (configuration_snapshot ->> 'optionGroupId')::uuid
        and option_group.product_id = (item_snapshot ->> 'productId')::uuid
        and option_group.option_group_code = configuration_snapshot ->> 'optionGroupCode'
        and coalesce(option_group.group_name, option_group.option_group_code)
          = configuration_snapshot ->> 'optionGroupLabel'
        and option_group.display_order = (configuration_snapshot ->> 'displayOrder')::smallint
        and option_value.id = (configuration_snapshot ->> 'optionValueId')::uuid
        and option_value.value_key = configuration_snapshot ->> 'optionValueKey'
        and option_value.label = configuration_snapshot ->> 'optionValueLabel'
        and option_value.is_active
      for share of option_group, option_value;
      if not found then
        raise exception 'ORDER_CATALOGUE_CHANGED' using errcode = 'PT409';
      end if;

      insert into public.order_item_configurations (
        order_item_id,
        display_order,
        option_group_id,
        option_group_code,
        option_group_label,
        option_value_id,
        option_value_key,
        option_value_label,
        selected_quantity
      ) values (
        created_item_id,
        (configuration_snapshot ->> 'displayOrder')::smallint,
        (configuration_snapshot ->> 'optionGroupId')::uuid,
        configuration_snapshot ->> 'optionGroupCode',
        configuration_snapshot ->> 'optionGroupLabel',
        (configuration_snapshot ->> 'optionValueId')::uuid,
        configuration_snapshot ->> 'optionValueKey',
        configuration_snapshot ->> 'optionValueLabel',
        (configuration_snapshot ->> 'selectedQuantity')::smallint
      );
    end loop;

    for adjustment_snapshot in
      select adjustment.value
      from jsonb_array_elements(item_snapshot -> 'adjustments') as adjustment(value)
    loop
      if adjustment_snapshot ->> 'adjustmentType' = 'option_delta' then
        perform 1
        from public.product_option_values as option_value
        join public.product_options as option_group
          on option_group.id = option_value.option_group_id
        where option_value.id = (adjustment_snapshot ->> 'optionValueId')::uuid
          and option_group.product_id = (item_snapshot ->> 'productId')::uuid
          and option_value.price_adjustment_source_code = adjustment_snapshot ->> 'sourceCode'
          and option_value.price_adjustment_label = adjustment_snapshot ->> 'label'
          and option_value.price_adjustment_pence = (adjustment_snapshot ->> 'unitAmountPence')::integer
          and option_value.is_active
        for share of option_value;
        if not found then
          raise exception 'ORDER_CATALOGUE_CHANGED' using errcode = 'PT409';
        end if;
      elsif adjustment_snapshot ->> 'adjustmentType' = 'shared_option_matrix' then
        perform 1
        from public.shared_option_price_adjustments as matrix
        where matrix.target_product_id = (item_snapshot ->> 'productId')::uuid
          and matrix.option_value_id = (adjustment_snapshot ->> 'optionValueId')::uuid
          and matrix.adjustment_source_code = adjustment_snapshot ->> 'sourceCode'
          and matrix.adjustment_label = adjustment_snapshot ->> 'label'
          and matrix.adjustment_amount_pence = (adjustment_snapshot ->> 'unitAmountPence')::integer
          and matrix.is_active
        for share;
        if not found then
          raise exception 'ORDER_CATALOGUE_CHANGED' using errcode = 'PT409';
        end if;
      elsif adjustment_snapshot ->> 'adjustmentType' = 'independent_addon' then
        perform 1
        from public.products as addon_product
        join public.product_prices as addon_price
          on addon_price.product_id = addon_product.id
        where addon_product.id = (adjustment_snapshot ->> 'relatedProductId')::uuid
          and addon_price.price_code = adjustment_snapshot ->> 'sourceCode'
          and addon_price.price_label = adjustment_snapshot ->> 'label'
          and addon_price.price_pence = (adjustment_snapshot ->> 'unitAmountPence')::integer
          and addon_product.availability = 'available'
          and addon_price.currency_code = 'GBP'
        for share of addon_product, addon_price;
        if not found then
          raise exception 'ORDER_CATALOGUE_CHANGED' using errcode = 'PT409';
        end if;
      else
        raise exception 'ORDER_SNAPSHOT_INVALID' using errcode = '22023';
      end if;

      insert into public.order_item_adjustments (
        order_item_id,
        adjustment_type,
        label,
        source_code,
        scope,
        option_value_id,
        related_product_id,
        unit_amount_pence,
        quantity,
        total_amount_pence
      ) values (
        created_item_id,
        adjustment_snapshot ->> 'adjustmentType',
        adjustment_snapshot ->> 'label',
        adjustment_snapshot ->> 'sourceCode',
        adjustment_snapshot ->> 'scope',
        (adjustment_snapshot ->> 'optionValueId')::uuid,
        (adjustment_snapshot ->> 'relatedProductId')::uuid,
        (adjustment_snapshot ->> 'unitAmountPence')::integer,
        (adjustment_snapshot ->> 'quantity')::smallint,
        (adjustment_snapshot ->> 'totalAmountPence')::integer
      );
    end loop;

    assembly_snapshot := item_snapshot -> 'assembly';
    if assembly_snapshot is not null and jsonb_typeof(assembly_snapshot) = 'object' then
      insert into public.order_item_assembly (
        order_item_id,
        label,
        unit_charge_pence,
        quantity,
        total_charge_pence,
        payment_timing
      ) values (
        created_item_id,
        assembly_snapshot ->> 'label',
        (assembly_snapshot ->> 'unitChargePence')::integer,
        (assembly_snapshot ->> 'quantity')::smallint,
        (assembly_snapshot ->> 'totalChargePence')::integer,
        assembly_snapshot ->> 'paymentTiming'
      );
    end if;
  end loop;

  update public.orders
  set snapshot_locked = true
  where orders.id = created_order_id;

  return query select
    'created'::text,
    created_order_reference,
    'confirmed'::text,
    created_order_total,
    created_assembly_total,
    created_order_id;
end;
$$;

revoke all on function public.create_card_order(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_card_order(text, text, jsonb, text) to service_role;

-- 5. Safe Stripe payment reconciliation RPC for the webhook listener
create or replace function public.reconcile_stripe_order_payment(
  p_payment_intent_id text,
  p_order_reference text default null
)
returns table (
  reconciled boolean,
  order_id uuid,
  order_reference text,
  status text,
  payment_state text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id uuid;
  target_ref text;
  target_status text;
  target_payment_state text;
begin
  if p_payment_intent_id is null or p_payment_intent_id = '' then
    return;
  end if;

  -- 1. Try to find by payment_intent_id
  select orders.id, orders.order_reference, orders.status, orders.payment_state
  into target_id, target_ref, target_status, target_payment_state
  from public.orders as orders
  where orders.payment_intent_id = p_payment_intent_id;

  -- 2. Fallback to order_reference if not found by payment_intent_id
  if target_id is null and p_order_reference is not null and p_order_reference <> '' then
    select orders.id, orders.order_reference, orders.status, orders.payment_state
    into target_id, target_ref, target_status, target_payment_state
    from public.orders as orders
    where orders.order_reference = p_order_reference;
  end if;

  if target_id is null then
    return;
  end if;

  -- Update order to confirmed and paid, attaching payment_intent_id
  update public.orders
  set
    status = case when orders.status = 'new' then 'confirmed' else orders.status end,
    payment_method = 'card',
    payment_state = 'paid',
    payment_intent_id = p_payment_intent_id,
    updated_at = now()
  where orders.id = target_id
  returning orders.id, orders.order_reference, orders.status, orders.payment_state
  into target_id, target_ref, target_status, target_payment_state;

  return query select true, target_id, target_ref, target_status, target_payment_state;
end;
$$;

revoke all on function public.reconcile_stripe_order_payment(text, text) from public, anon, authenticated;
grant execute on function public.reconcile_stripe_order_payment(text, text) to service_role;

-- 6. Safe Stripe payment failure RPC
create or replace function public.fail_stripe_order_payment(
  p_payment_intent_id text,
  p_order_reference text default null
)
returns table (
  updated boolean,
  order_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id uuid;
begin
  if p_payment_intent_id is null or p_payment_intent_id = '' then
    return;
  end if;

  select orders.id into target_id
  from public.orders as orders
  where orders.payment_intent_id = p_payment_intent_id;

  if target_id is null and p_order_reference is not null and p_order_reference <> '' then
    select orders.id into target_id
    from public.orders as orders
    where orders.order_reference = p_order_reference;
  end if;

  if target_id is null then
    return;
  end if;

  update public.orders
  set
    payment_state = 'failed',
    updated_at = now()
  where orders.id = target_id;

  return query select true, target_id;
end;
$$;

revoke all on function public.fail_stripe_order_payment(text, text) from public, anon, authenticated;
grant execute on function public.fail_stripe_order_payment(text, text) to service_role;

commit;
