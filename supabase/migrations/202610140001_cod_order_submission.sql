begin;

-- Phase 6B adds two server-only RPCs. Browser roles retain no direct or RPC
-- write access to the private order ledger.

-- The backend credential receives only the two RPC capabilities below for
-- order placement. It cannot bypass the transaction function with direct
-- ledger DML, even though service_role bypasses RLS.
revoke all on table public.orders from service_role;
revoke all on table public.order_items from service_role;
revoke all on table public.order_item_configurations from service_role;
revoke all on table public.order_item_adjustments from service_role;
revoke all on table public.order_item_assembly from service_role;
revoke all on table public.order_status_events from service_role;
revoke all on sequence public.order_status_events_id_seq from service_role;

create table public.order_submission_rate_limits (
  key_hash text primary key,
  window_started_at timestamptz not null,
  request_count integer not null,
  updated_at timestamptz not null,
  constraint order_submission_rate_limits_key_hash_check
    check (key_hash ~ '^[0-9a-f]{64}$'),
  constraint order_submission_rate_limits_request_count_check
    check (request_count >= 0),
  constraint order_submission_rate_limits_timestamps_check
    check (updated_at >= window_started_at)
);

comment on table public.order_submission_rate_limits is
  'Private distributed abuse-control counters containing only keyed hashes, never raw customer or network identifiers.';

create index order_submission_rate_limits_updated_at_idx
  on public.order_submission_rate_limits (updated_at);

alter table public.order_submission_rate_limits enable row level security;

revoke all on table public.order_submission_rate_limits
  from public, anon, authenticated, service_role;

create function public.consume_order_submission_rate_limit(
  p_key_hashes text[],
  p_max_requests integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  lock_acquired_at timestamptz;
  current_key_hash text;
  blocked_until timestamptz;
  row_time timestamptz;
begin
  if p_key_hashes is null
    or cardinality(p_key_hashes) not between 1 and 4
    or exists (
      select 1
      from unnest(p_key_hashes) as supplied(key_hash)
      where supplied.key_hash is null
        or supplied.key_hash !~ '^[0-9a-f]{64}$'
    )
    or p_max_requests is null
    or p_max_requests not between 1 and 100
    or p_window_seconds is null
    or p_window_seconds not between 10 and 86400 then
    raise exception 'ORDER_RATE_LIMIT_INPUT_INVALID' using errcode = '22023';
  end if;

  -- Lock keys in a stable order to avoid deadlocks when callers submit the
  -- same identity dimensions in a different order.
  for current_key_hash in
    select distinct supplied.key_hash
    from unnest(p_key_hashes) as supplied(key_hash)
    order by supplied.key_hash
  loop
    row_time := clock_timestamp();

    insert into public.order_submission_rate_limits (
      key_hash,
      window_started_at,
      request_count,
      updated_at
    ) values (
      current_key_hash,
      row_time,
      0,
      row_time
    )
    on conflict (key_hash) do nothing;

    perform 1
    from public.order_submission_rate_limits as rate_limit
    where rate_limit.key_hash = current_key_hash
    for update;

  end loop;

  -- Measure time only after every requested row is locked. A transaction that
  -- started earlier can wait behind a later transaction, so statement time is
  -- not a safe ordering value for these persistent timestamps. The greatest
  -- existing timestamp also prevents a backwards wall-clock adjustment from
  -- violating the row's monotonic timestamp constraint.
  select greatest(
      clock_timestamp(),
      max(rate_limit.window_started_at),
      max(rate_limit.updated_at)
    )
    into lock_acquired_at
    from public.order_submission_rate_limits as rate_limit
    where rate_limit.key_hash = any(p_key_hashes);

  update public.order_submission_rate_limits as rate_limit
    set window_started_at = lock_acquired_at,
        request_count = 0,
        updated_at = lock_acquired_at
    where rate_limit.key_hash = any(p_key_hashes)
      and (
        rate_limit.request_count = 0
        or rate_limit.window_started_at
          <= lock_acquired_at - make_interval(secs => p_window_seconds)
      );

  select max(rate_limit.window_started_at + make_interval(secs => p_window_seconds))
    into blocked_until
    from public.order_submission_rate_limits as rate_limit
    where rate_limit.key_hash = any(p_key_hashes)
      and rate_limit.request_count >= p_max_requests;

  if blocked_until is not null then
    update public.order_submission_rate_limits as rate_limit
      set updated_at = lock_acquired_at
      where rate_limit.key_hash = any(p_key_hashes);

    return query select
      false,
      greatest(1, ceil(extract(epoch from blocked_until - lock_acquired_at))::integer);
    return;
  end if;

  update public.order_submission_rate_limits as rate_limit
    set request_count = rate_limit.request_count + 1,
        updated_at = lock_acquired_at
    where rate_limit.key_hash = any(p_key_hashes);

  -- Do not wait on unrelated limiter rows while holding the requested key
  -- locks. SKIP LOCKED prevents two cleanup scans from forming a lock cycle,
  -- and the bound prevents a request from doing unbounded maintenance work.
  with stale_rate_limits as (
    select stale.key_hash
    from public.order_submission_rate_limits as stale
    where stale.updated_at < lock_acquired_at - interval '7 days'
      and not (stale.key_hash = any(p_key_hashes))
    order by stale.updated_at, stale.key_hash
    limit 100
    for update skip locked
  )
  delete from public.order_submission_rate_limits as stale
  using stale_rate_limits
  where stale.key_hash = stale_rate_limits.key_hash;

  return query select true, p_window_seconds;
end;
$$;

revoke execute on function public.consume_order_submission_rate_limit(
  text[], integer, integer
) from public, anon, authenticated;
grant execute on function public.consume_order_submission_rate_limit(
  text[], integer, integer
) to service_role;

create function public.create_cod_order(
  p_idempotency_key_hash text,
  p_request_fingerprint text,
  p_snapshot jsonb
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

  -- The unique idempotency constraint serializes concurrent retries. A
  -- customer-facing reference collision is retried independently.
  for reference_attempt in 1..5 loop
    begin
      insert into public.orders (
        idempotency_key_hash,
        request_fingerprint,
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

  -- Serialize this decision against every delivery-rule INSERT, UPDATE and
  -- DELETE, including a new or newly enabled deny rule. The management path
  -- uses single-statement DML transactions, which acquire ROW EXCLUSIVE before
  -- touching rows; taking SHARE here therefore covers phantoms without an
  -- advisory/row-lock inversion. Idempotent replays return before this lock.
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

  -- Phase 6A's six deferred order-total triggers validate every item and
  -- aggregate, then set snapshot_locked. Narrowing this to those trigger names
  -- avoids firing unrelated caller constraints. Restore their default deferred
  -- mode before returning so another RPC call in the same transaction can
  -- insert its header before its children.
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

revoke execute on function public.create_cod_order(text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_cod_order(text, text, jsonb)
  to service_role;

commit;
