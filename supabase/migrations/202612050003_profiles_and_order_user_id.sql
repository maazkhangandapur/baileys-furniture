-- Migration: 202612050003_profiles_and_order_user_id.sql
-- Description: Ensure existing databases receive profiles delivery address columns,
--              restore search_path hardening on handle_new_user(), link orders to
--              auth.users via nullable user_id, grant service_role read access on
--              order_item_configurations, and accept optional p_user_id in order RPCs.

begin;

-- 1. Backfill missing delivery address columns on pre-existing public.profiles tables
alter table public.profiles
  add column if not exists address_line_1 text,
  add column if not exists address_line_2 text,
  add column if not exists town_city text,
  add column if not exists postcode text;

-- 2. Restore SET search_path = '' security hardening on public.handle_new_user()
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name, last_name, phone)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'first_name'), ''), 'Valued'),
    coalesce(nullif(trim(new.raw_user_meta_data->>'last_name'), ''), 'Customer'),
    nullif(trim(new.raw_user_meta_data->>'phone'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 3. Link orders to authenticated accounts via nullable user_id + composite index
alter table public.orders
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists orders_user_id_created_at_idx
  on public.orders (user_id, created_at desc);

-- Allow signed-in customers to read their linked orders even if checkout email differs
drop policy if exists orders_customer_user_id_read on public.orders;
create policy orders_customer_user_id_read
  on public.orders for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists order_items_customer_user_id_read on public.order_items;
create policy order_items_customer_user_id_read
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1
      from public.orders
      where public.orders.id = public.order_items.order_id
        and public.orders.user_id = auth.uid()
    )
  );

drop policy if exists order_item_configurations_customer_user_id_read on public.order_item_configurations;
create policy order_item_configurations_customer_user_id_read
  on public.order_item_configurations for select
  to authenticated
  using (
    exists (
      select 1
      from public.order_items
      join public.orders on public.orders.id = public.order_items.order_id
      where public.order_items.id = public.order_item_configurations.order_item_id
        and public.orders.user_id = auth.uid()
    )
  );

-- 4. Grant SELECT on order_item_configurations to service_role for server-side reads
grant select on table public.order_item_configurations to service_role;

-- 5. Update create_cod_order to accept optional p_user_id uuid default null
drop function if exists public.create_cod_order(text, text, jsonb);

create or replace function public.create_cod_order(
  p_idempotency_key_hash text,
  p_request_fingerprint text,
  p_snapshot jsonb,
  p_user_id uuid default null
)
returns table (
  outcome text,
  order_reference text,
  status text,
  order_payment_total_pence integer,
  assembly_total_pence integer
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

  for reference_attempt in 1..5 loop
    begin
      insert into public.orders (
        idempotency_key_hash,
        request_fingerprint,
        user_id,
        status,
        payment_requirement,
        payment_method,
        payment_state,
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
        p_user_id,
        'new',
        'cod_eligible',
        'cash_on_delivery',
        'pending_collection',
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
        id,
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

      if failed_constraint = 'orders_idempotency_key_hash_key' then
        select
          orders.request_fingerprint,
          orders.order_reference,
          orders.status,
          orders.order_payment_total_pence,
          orders.assembly_total_pence,
          orders.snapshot_locked
        into existing_order
        from public.orders as orders
        where orders.idempotency_key_hash = p_idempotency_key_hash;

        if existing_order.request_fingerprint is distinct from p_request_fingerprint then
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
          existing_order.assembly_total_pence::integer;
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
      and product.cod_eligible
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
      true,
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
      if adjustment_snapshot ->> 'adjustmentKind' = 'material_adjustment' then
        perform 1
        from public.material_price_adjustments as adjustment
        where adjustment.product_id = (item_snapshot ->> 'productId')::uuid
          and adjustment.adjustment_code = adjustment_snapshot ->> 'sourceCode'
          and adjustment.adjustment_pence =
            (adjustment_snapshot ->> 'unitAmountPence')::integer
          and adjustment.currency_code = 'GBP'
        for share;
      elsif adjustment_snapshot ->> 'adjustmentKind' = 'bed_addon' then
        perform 1
        from public.bed_addons as adjustment
        where adjustment.addon_price_code = adjustment_snapshot ->> 'sourceCode'
          and adjustment.price_pence =
            (adjustment_snapshot ->> 'unitAmountPence')::integer
          and adjustment.currency_code = 'GBP'
          and (
            adjustment.target_product_id is null
            or adjustment.target_product_id = (item_snapshot ->> 'productId')::uuid
          )
        for share;
      elsif adjustment_snapshot ->> 'adjustmentKind' = 'wardrobe_addon' then
        perform 1
        from public.wardrobe_addons as adjustment
        where adjustment.complete_set_product_id =
            (item_snapshot ->> 'productId')::uuid
          and adjustment.wardrobe_addon_code = adjustment_snapshot ->> 'sourceCode'
          and adjustment.addon_product_id =
            (adjustment_snapshot ->> 'relatedProductId')::uuid
          and adjustment.addon_price_pence =
            (adjustment_snapshot ->> 'unitAmountPence')::integer
          and adjustment.currency_code = 'GBP'
        for share;
      else
        raise exception 'ORDER_SNAPSHOT_INVALID' using errcode = '22023';
      end if;
      if not found then
        raise exception 'ORDER_CATALOGUE_CHANGED' using errcode = 'PT409';
      end if;

      insert into public.order_item_adjustments (
        order_item_id,
        adjustment_kind,
        source_code,
        label,
        scope,
        option_value_id,
        related_product_id,
        unit_amount_pence,
        quantity,
        total_amount_pence
      ) values (
        created_item_id,
        adjustment_snapshot ->> 'adjustmentKind',
        adjustment_snapshot ->> 'sourceCode',
        adjustment_snapshot ->> 'label',
        adjustment_snapshot ->> 'scope',
        (adjustment_snapshot ->> 'optionValueId')::uuid,
        (adjustment_snapshot ->> 'relatedProductId')::uuid,
        (adjustment_snapshot ->> 'unitAmountPence')::integer,
        (adjustment_snapshot ->> 'quantity')::smallint,
        (adjustment_snapshot ->> 'totalAmountPence')::integer
      );
    end loop;

    assembly_snapshot := item_snapshot -> 'assembly';
    if assembly_snapshot is not null and jsonb_typeof(assembly_snapshot) <> 'null' then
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
        'pay_technician_after_completion'
      );
    end if;
  end loop;

  set constraints
    public.order_items_adjustment_totals_check,
    public.order_item_adjustments_totals_check,
    public.order_item_assembly_item_totals_check,
    public.orders_snapshot_totals_check,
    public.order_items_snapshot_totals_check,
    public.order_item_assembly_snapshot_totals_check
  immediate;

  if not exists (
    select 1
    from public.orders as orders
    where orders.id = created_order_id
      and orders.snapshot_locked
  ) then
    raise exception 'ORDER_SNAPSHOT_NOT_FINALIZED' using errcode = 'PT503';
  end if;

  set constraints
    public.order_items_adjustment_totals_check,
    public.order_item_adjustments_totals_check,
    public.order_item_assembly_item_totals_check,
    public.orders_snapshot_totals_check,
    public.order_items_snapshot_totals_check,
    public.order_item_assembly_snapshot_totals_check
  deferred;

  return query select
    'created'::text,
    created_order_reference,
    'new'::text,
    created_order_total,
    created_assembly_total;
end;
$$;

revoke all on function public.create_cod_order(text, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.create_cod_order(text, text, jsonb, uuid) to service_role;

-- 6. Update create_card_order to accept optional p_user_id uuid default null
drop function if exists public.create_card_order(text, text, jsonb, text);

create or replace function public.create_card_order(
  p_idempotency_key_hash text,
  p_request_fingerprint text,
  p_snapshot jsonb,
  p_payment_intent_id text,
  p_user_id uuid default null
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
    if existing_order.request_fingerprint is distinct from p_request_fingerprint then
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

  for reference_attempt in 1..5 loop
    begin
      insert into public.orders (
        idempotency_key_hash,
        request_fingerprint,
        user_id,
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
        p_user_id,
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

      if failed_constraint = 'orders_idempotency_key_hash_key'
        or failed_constraint = 'orders_payment_intent_id_uidx' then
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
        where (
          failed_constraint = 'orders_idempotency_key_hash_key'
          and orders.idempotency_key_hash = p_idempotency_key_hash
        )
        or (
          failed_constraint = 'orders_payment_intent_id_uidx'
          and orders.payment_intent_id = p_payment_intent_id
        );

        if existing_order.request_fingerprint is distinct from p_request_fingerprint then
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
      if adjustment_snapshot ->> 'adjustmentKind' = 'material_adjustment' then
        perform 1
        from public.material_price_adjustments as adjustment
        where adjustment.product_id = (item_snapshot ->> 'productId')::uuid
          and adjustment.adjustment_code = adjustment_snapshot ->> 'sourceCode'
          and adjustment.adjustment_pence =
            (adjustment_snapshot ->> 'unitAmountPence')::integer
          and adjustment.currency_code = 'GBP'
        for share;
      elsif adjustment_snapshot ->> 'adjustmentKind' = 'bed_addon' then
        perform 1
        from public.bed_addons as adjustment
        where adjustment.addon_price_code = adjustment_snapshot ->> 'sourceCode'
          and adjustment.price_pence =
            (adjustment_snapshot ->> 'unitAmountPence')::integer
          and adjustment.currency_code = 'GBP'
          and (
            adjustment.target_product_id is null
            or adjustment.target_product_id = (item_snapshot ->> 'productId')::uuid
          )
        for share;
      elsif adjustment_snapshot ->> 'adjustmentKind' = 'wardrobe_addon' then
        perform 1
        from public.wardrobe_addons as adjustment
        where adjustment.complete_set_product_id =
            (item_snapshot ->> 'productId')::uuid
          and adjustment.wardrobe_addon_code = adjustment_snapshot ->> 'sourceCode'
          and adjustment.addon_product_id =
            (adjustment_snapshot ->> 'relatedProductId')::uuid
          and adjustment.addon_price_pence =
            (adjustment_snapshot ->> 'unitAmountPence')::integer
          and adjustment.currency_code = 'GBP'
        for share;
      else
        raise exception 'ORDER_SNAPSHOT_INVALID' using errcode = '22023';
      end if;
      if not found then
        raise exception 'ORDER_CATALOGUE_CHANGED' using errcode = 'PT409';
      end if;

      insert into public.order_item_adjustments (
        order_item_id,
        adjustment_kind,
        source_code,
        label,
        scope,
        option_value_id,
        related_product_id,
        unit_amount_pence,
        quantity,
        total_amount_pence
      ) values (
        created_item_id,
        adjustment_snapshot ->> 'adjustmentKind',
        adjustment_snapshot ->> 'sourceCode',
        adjustment_snapshot ->> 'label',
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
        'pay_technician_after_completion'
      );
    end if;
  end loop;

  set constraints
    public.order_items_adjustment_totals_check,
    public.order_item_adjustments_totals_check,
    public.order_item_assembly_item_totals_check,
    public.orders_snapshot_totals_check,
    public.order_items_snapshot_totals_check,
    public.order_item_assembly_snapshot_totals_check
  immediate;

  if not exists (
    select 1
    from public.orders as orders
    where orders.id = created_order_id
      and orders.snapshot_locked
  ) then
    raise exception 'ORDER_SNAPSHOT_NOT_FINALIZED' using errcode = 'PT503';
  end if;

  set constraints
    public.order_items_adjustment_totals_check,
    public.order_item_adjustments_totals_check,
    public.order_item_assembly_item_totals_check,
    public.orders_snapshot_totals_check,
    public.order_items_snapshot_totals_check,
    public.order_item_assembly_snapshot_totals_check
  deferred;

  return query select
    'created'::text,
    created_order_reference,
    'confirmed'::text,
    created_order_total,
    created_assembly_total,
    created_order_id;
end;
$$;

revoke all on function public.create_card_order(text, text, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.create_card_order(text, text, jsonb, text, uuid) to service_role;

commit;
