begin;

-- Phase 6A only: this migration creates a private order ledger. It deliberately
-- grants no order write capability to anon or authenticated API callers.

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_reference text not null default (
    'BF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4)) ||
    '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4)) ||
    '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4)) ||
    '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4))
  ),
  idempotency_key_hash text not null,
  request_fingerprint text not null,
  status text not null default 'new',
  payment_requirement text not null,
  payment_method text not null,
  payment_state text not null,
  currency_code text not null default 'GBP',
  customer_full_name text not null,
  customer_email text not null,
  customer_mobile text not null,
  delivery_address_line_1 text not null,
  delivery_address_line_2 text,
  delivery_town_city text not null,
  delivery_postcode text not null,
  delivery_floor_number smallint not null,
  delivery_has_suitable_working_lift boolean not null,
  delivery_instructions text,
  merchandise_subtotal_pence integer not null,
  delivery_charge_pence integer not null default 0,
  floor_handling_charge_pence integer not null,
  order_payment_total_pence integer not null,
  assembly_total_pence integer not null default 0,
  snapshot_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_order_reference_key unique (order_reference),
  constraint orders_idempotency_key_hash_key unique (idempotency_key_hash),
  constraint orders_order_reference_format_check
    check (order_reference ~ '^BF-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$'),
  constraint orders_idempotency_key_hash_check
    check (idempotency_key_hash ~ '^[0-9a-f]{64}$'),
  constraint orders_request_fingerprint_check
    check (request_fingerprint ~ '^[0-9a-f]{64}$'),
  constraint orders_status_check
    check (status in ('new', 'confirmed', 'delivered', 'cancelled')),
  constraint orders_payment_requirement_check
    check (payment_requirement in ('cod_eligible', 'advance_payment_required')),
  constraint orders_payment_method_check
    check (payment_method in ('cash_on_delivery', 'online')),
  constraint orders_payment_state_check
    check (payment_state in ('pending_collection', 'pending_gateway', 'paid', 'failed', 'refunded')),
  constraint orders_payment_combination_check check (
    (
      payment_requirement = 'cod_eligible'
      and payment_method = 'cash_on_delivery'
      and payment_state in ('pending_collection', 'paid', 'refunded')
    )
    or (
      payment_requirement = 'advance_payment_required'
      and payment_method = 'online'
      and payment_state in ('pending_gateway', 'paid', 'failed', 'refunded')
    )
  ),
  constraint orders_currency_code_check check (currency_code = 'GBP'),
  constraint orders_customer_full_name_check
    check (length(btrim(customer_full_name)) between 2 and 100),
  constraint orders_customer_email_check check (
    customer_email = lower(btrim(customer_email))
    and length(customer_email) between 3 and 254
    and customer_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  constraint orders_customer_mobile_check
    check (customer_mobile ~ '^\+447[0-9]{9}$'),
  constraint orders_delivery_address_line_1_check
    check (length(btrim(delivery_address_line_1)) between 2 and 200),
  constraint orders_delivery_address_line_2_check
    check (delivery_address_line_2 is null or length(delivery_address_line_2) between 1 and 200),
  constraint orders_delivery_town_city_check
    check (length(btrim(delivery_town_city)) between 2 and 100),
  constraint orders_delivery_postcode_check check (
    delivery_postcode = upper(delivery_postcode)
    and delivery_postcode !~ '[[:space:]]'
    and delivery_postcode ~ '^(GIR0AA|([A-PR-UWYZ][0-9]{1,2}|[A-PR-UWYZ][A-HK-Y][0-9]{1,2}|[A-PR-UWYZ][0-9][A-HJKPSTUW]|[A-PR-UWYZ][A-HK-Y][0-9][ABEHMNPRVWXY])[0-9][ABD-HJLNP-UW-Z]{2})$'
  ),
  constraint orders_delivery_floor_number_check
    check (delivery_floor_number between 0 and 50),
  constraint orders_ground_floor_lift_check
    check (delivery_floor_number > 0 or not delivery_has_suitable_working_lift),
  constraint orders_delivery_instructions_check
    check (delivery_instructions is null or length(delivery_instructions) between 1 and 500),
  constraint orders_money_non_negative_check check (
    merchandise_subtotal_pence >= 0
    and delivery_charge_pence >= 0
    and floor_handling_charge_pence >= 0
    and order_payment_total_pence >= 0
    and assembly_total_pence >= 0
  ),
  constraint orders_free_delivery_check check (delivery_charge_pence = 0),
  constraint orders_floor_handling_charge_check check (
    floor_handling_charge_pence = case
      when delivery_floor_number = 0 or delivery_has_suitable_working_lift then 0
      else delivery_floor_number * 1000
    end
  ),
  constraint orders_payment_total_check check (
    order_payment_total_pence =
      merchandise_subtotal_pence + delivery_charge_pence + floor_handling_charge_pence
  ),
  constraint orders_timestamps_check check (updated_at >= created_at)
);

comment on table public.orders is
  'Private immutable-at-creation guest order ledger. Phase 6A exposes no order submission API.';
comment on column public.orders.order_reference is
  'Customer-facing BF-XXXX-XXXX-XXXX-XXXX reference generated from 64 random bits; the unique constraint is authoritative.';
comment on column public.orders.assembly_total_pence is
  'Separate amount payable directly to the technician; excluded from order_payment_total_pence.';
comment on column public.orders.delivery_postcode is
  'Uppercase compact validated UK postcode without whitespace.';
comment on column public.orders.snapshot_locked is
  'Set internally by deferred validation after the complete creation snapshot reconciles; never supplied by a customer.';

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  line_position smallint not null,
  product_id uuid not null,
  product_code text not null,
  product_name text not null,
  quantity smallint not null,
  cod_eligible_at_order boolean not null,
  base_price_source_code text not null,
  base_price_label text not null,
  base_unit_price_pence integer not null,
  configured_unit_price_pence integer not null,
  configured_product_subtotal_pence integer not null,
  independent_addons_subtotal_pence integer not null,
  line_total_pence integer not null,
  created_at timestamptz not null default now(),
  constraint order_items_order_id_fkey
    foreign key (order_id) references public.orders (id) on delete cascade,
  constraint order_items_product_id_fkey
    foreign key (product_id) references public.products (id) on delete restrict,
  constraint order_items_order_line_position_key unique (order_id, line_position),
  constraint order_items_line_position_check check (line_position between 0 and 24),
  constraint order_items_product_code_check check (product_code ~ '^BF-P[0-9]{3}$'),
  constraint order_items_product_name_check
    check (length(btrim(product_name)) between 1 and 200),
  constraint order_items_quantity_check check (quantity between 1 and 99),
  constraint order_items_base_price_source_code_check
    check (length(btrim(base_price_source_code)) between 1 and 100),
  constraint order_items_base_price_label_check
    check (length(btrim(base_price_label)) between 1 and 200),
  constraint order_items_money_check check (
    base_unit_price_pence >= 0
    and configured_unit_price_pence >= base_unit_price_pence
    and configured_product_subtotal_pence = configured_unit_price_pence * quantity
    and independent_addons_subtotal_pence >= 0
    and line_total_pence = configured_product_subtotal_pence + independent_addons_subtotal_pence
  )
);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_code_idx on public.order_items (product_code);

create table public.order_item_configurations (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null,
  display_order smallint not null,
  option_group_id uuid not null,
  option_group_code text not null,
  option_group_label text not null,
  option_value_id uuid not null,
  option_value_key text not null,
  option_value_label text not null,
  selected_quantity smallint,
  created_at timestamptz not null default now(),
  constraint order_item_configurations_order_item_id_fkey
    foreign key (order_item_id) references public.order_items (id) on delete cascade,
  constraint order_item_configurations_item_value_key
    unique (order_item_id, option_value_id),
  constraint order_item_configurations_display_order_check
    check (display_order between 0 and 32767),
  constraint order_item_configurations_group_code_check
    check (length(btrim(option_group_code)) between 1 and 100),
  constraint order_item_configurations_group_label_check
    check (length(btrim(option_group_label)) between 1 and 100),
  constraint order_item_configurations_value_key_check
    check (length(btrim(option_value_key)) between 1 and 200),
  constraint order_item_configurations_value_label_check
    check (length(btrim(option_value_label)) between 1 and 200),
  constraint order_item_configurations_selected_quantity_check
    check (selected_quantity is null or selected_quantity between 1 and 99)
);

create index order_item_configurations_order_item_id_idx
  on public.order_item_configurations (order_item_id);

create table public.order_item_adjustments (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null,
  adjustment_kind text not null,
  source_code text not null,
  label text not null,
  scope text not null,
  option_value_id uuid,
  related_product_id uuid,
  unit_amount_pence integer not null,
  quantity smallint not null,
  total_amount_pence integer not null,
  created_at timestamptz not null default now(),
  constraint order_item_adjustments_order_item_id_fkey
    foreign key (order_item_id) references public.order_items (id) on delete cascade,
  constraint order_item_adjustments_item_source_key
    unique nulls not distinct (order_item_id, source_code, option_value_id),
  constraint order_item_adjustments_kind_check
    check (adjustment_kind in ('material_adjustment', 'bed_addon', 'wardrobe_addon')),
  constraint order_item_adjustments_source_code_check
    check (length(btrim(source_code)) between 1 and 100),
  constraint order_item_adjustments_label_check
    check (length(btrim(label)) between 1 and 200),
  constraint order_item_adjustments_scope_check
    check (scope in ('product_unit', 'independent')),
  constraint order_item_adjustments_kind_scope_check check (
    (adjustment_kind in ('material_adjustment', 'bed_addon') and scope = 'product_unit')
    or (adjustment_kind = 'wardrobe_addon' and scope = 'independent')
  ),
  constraint order_item_adjustments_quantity_check check (quantity between 1 and 99),
  constraint order_item_adjustments_money_check check (
    unit_amount_pence >= 0
    and total_amount_pence = unit_amount_pence * quantity
  )
);

create index order_item_adjustments_order_item_id_idx
  on public.order_item_adjustments (order_item_id);

create table public.order_item_assembly (
  order_item_id uuid primary key,
  label text not null,
  unit_charge_pence integer not null,
  quantity smallint not null,
  total_charge_pence integer not null,
  payment_timing text not null default 'pay_technician_after_completion',
  created_at timestamptz not null default now(),
  constraint order_item_assembly_order_item_id_fkey
    foreign key (order_item_id) references public.order_items (id) on delete cascade,
  constraint order_item_assembly_label_check
    check (length(btrim(label)) between 1 and 200),
  constraint order_item_assembly_quantity_check check (quantity between 1 and 99),
  constraint order_item_assembly_total_check check (
    unit_charge_pence >= 0
    and total_charge_pence = unit_charge_pence * quantity
  ),
  constraint order_item_assembly_payment_timing_check
    check (payment_timing = 'pay_technician_after_completion')
);

create table public.order_status_events (
  id bigint generated always as identity primary key,
  order_id uuid not null,
  from_status text,
  to_status text not null,
  actor_user_id uuid,
  note text,
  created_at timestamptz not null default now(),
  constraint order_status_events_order_id_fkey
    foreign key (order_id) references public.orders (id) on delete cascade,
  constraint order_status_events_actor_user_id_fkey
    foreign key (actor_user_id) references auth.users (id) on delete set null,
  constraint order_status_events_from_status_check
    check (from_status is null or from_status in ('new', 'confirmed', 'delivered', 'cancelled')),
  constraint order_status_events_to_status_check
    check (to_status in ('new', 'confirmed', 'delivered', 'cancelled')),
  constraint order_status_events_transition_shape_check check (
    (from_status is null and to_status = 'new')
    or (from_status = 'new' and to_status in ('confirmed', 'cancelled'))
    or (from_status = 'confirmed' and to_status in ('delivered', 'cancelled'))
  ),
  constraint order_status_events_note_check
    check (note is null or length(note) between 1 and 1000)
);

create index order_status_events_order_created_idx
  on public.order_status_events (order_id, created_at, id);

create function public.set_order_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger orders_set_updated_at
before update on public.orders
for each row execute function public.set_order_updated_at();

create function public.enforce_order_status_transition()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status = old.status then
    return new;
  end if;
  if (old.status = 'new' and new.status in ('confirmed', 'cancelled'))
    or (old.status = 'confirmed' and new.status in ('delivered', 'cancelled')) then
    return new;
  end if;
  raise exception 'Invalid order status transition.' using errcode = '23514';
end;
$$;

create trigger orders_enforce_status_transition
before update of status on public.orders
for each row execute function public.enforce_order_status_transition();

create function public.record_order_status_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_events (
      order_id,
      from_status,
      to_status,
      actor_user_id
    ) values (
      new.id,
      null,
      new.status,
      auth.uid()
    );
  elsif new.status is distinct from old.status then
    insert into public.order_status_events (
      order_id,
      from_status,
      to_status,
      actor_user_id
    ) values (
      new.id,
      old.status,
      new.status,
      auth.uid()
    );
  end if;
  return new;
end;
$$;

create trigger orders_record_status_event
after insert or update of status on public.orders
for each row execute function public.record_order_status_event();

create function public.protect_order_snapshot()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if row(
    new.id,
    new.order_reference,
    new.idempotency_key_hash,
    new.request_fingerprint,
    new.payment_requirement,
    new.payment_method,
    new.currency_code,
    new.customer_full_name,
    new.customer_email,
    new.customer_mobile,
    new.delivery_address_line_1,
    new.delivery_address_line_2,
    new.delivery_town_city,
    new.delivery_postcode,
    new.delivery_floor_number,
    new.delivery_has_suitable_working_lift,
    new.delivery_instructions,
    new.merchandise_subtotal_pence,
    new.delivery_charge_pence,
    new.floor_handling_charge_pence,
    new.order_payment_total_pence,
    new.assembly_total_pence,
    new.created_at
  ) is distinct from row(
    old.id,
    old.order_reference,
    old.idempotency_key_hash,
    old.request_fingerprint,
    old.payment_requirement,
    old.payment_method,
    old.currency_code,
    old.customer_full_name,
    old.customer_email,
    old.customer_mobile,
    old.delivery_address_line_1,
    old.delivery_address_line_2,
    old.delivery_town_city,
    old.delivery_postcode,
    old.delivery_floor_number,
    old.delivery_has_suitable_working_lift,
    old.delivery_instructions,
    old.merchandise_subtotal_pence,
    old.delivery_charge_pence,
    old.floor_handling_charge_pence,
    old.order_payment_total_pence,
    old.assembly_total_pence,
    old.created_at
  ) then
    raise exception 'Order customer and financial snapshots are immutable.' using errcode = '23514';
  end if;

  if new.snapshot_locked is distinct from old.snapshot_locked
    and not (
      not old.snapshot_locked
      and new.snapshot_locked
      and pg_trigger_depth() > 1
    ) then
    raise exception 'The order snapshot lock is managed internally.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger orders_protect_snapshot
before update on public.orders
for each row execute function public.protect_order_snapshot();

create function public.protect_order_child_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_order_id uuid;
  order_snapshot_locked boolean;
begin
  if tg_op <> 'INSERT' then
    raise exception 'Order snapshot rows are immutable.' using errcode = '23514';
  end if;

  if tg_table_name = 'order_items' then
    target_order_id := new.order_id;
  else
    select item.order_id
      into target_order_id
      from public.order_items as item
      where item.id = new.order_item_id;
  end if;

  if target_order_id is null then
    return new;
  end if;

  select orders.snapshot_locked
    into order_snapshot_locked
    from public.orders as orders
    where orders.id = target_order_id;

  if order_snapshot_locked then
    raise exception 'The finalized order snapshot cannot accept more rows.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger order_items_protect_snapshot
before insert or update or delete on public.order_items
for each row execute function public.protect_order_child_snapshot();

create trigger order_item_configurations_protect_snapshot
before insert or update or delete on public.order_item_configurations
for each row execute function public.protect_order_child_snapshot();

create trigger order_item_adjustments_protect_snapshot
before insert or update or delete on public.order_item_adjustments
for each row execute function public.protect_order_child_snapshot();

create trigger order_item_assembly_protect_snapshot
before insert or update or delete on public.order_item_assembly
for each row execute function public.protect_order_child_snapshot();

create function public.protect_order_status_event()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'Order status history is append-only.' using errcode = '23514';
end;
$$;

create trigger order_status_events_protect_history
before update or delete on public.order_status_events
for each row execute function public.protect_order_status_event();

-- Deferred aggregate checks let a future Phase 6B transaction insert the
-- order header before its children while still rejecting partial snapshots at
-- commit. The function is trigger-only, has a fixed search_path, and is not
-- executable through the API roles.
create function public.assert_order_item_snapshot_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_item_ids uuid[] := array[]::uuid[];
  target_item_id uuid;
  candidate_item_id uuid;
  stored_quantity smallint;
  stored_base_unit integer;
  stored_configured_unit integer;
  stored_configured_subtotal integer;
  stored_independent_subtotal integer;
  stored_line_total integer;
  calculated_product_unit_adjustments bigint;
  calculated_independent_adjustments bigint;
  invalid_product_unit_quantity boolean;
  invalid_assembly_quantity boolean;
begin
  if tg_table_name = 'order_items' then
    if tg_op <> 'INSERT' then
      candidate_item_id := old.id;
      if candidate_item_id is not null
        and not candidate_item_id = any(target_item_ids) then
        target_item_ids := array_append(target_item_ids, candidate_item_id);
      end if;
    end if;
    if tg_op <> 'DELETE' then
      candidate_item_id := new.id;
      if candidate_item_id is not null
        and not candidate_item_id = any(target_item_ids) then
        target_item_ids := array_append(target_item_ids, candidate_item_id);
      end if;
    end if;
  else
    if tg_op <> 'INSERT' then
      candidate_item_id := old.order_item_id;
      if candidate_item_id is not null
        and not candidate_item_id = any(target_item_ids) then
        target_item_ids := array_append(target_item_ids, candidate_item_id);
      end if;
    end if;
    if tg_op <> 'DELETE' then
      candidate_item_id := new.order_item_id;
      if candidate_item_id is not null
        and not candidate_item_id = any(target_item_ids) then
        target_item_ids := array_append(target_item_ids, candidate_item_id);
      end if;
    end if;
  end if;

  foreach target_item_id in array target_item_ids loop
    select
      item.quantity,
      item.base_unit_price_pence,
      item.configured_unit_price_pence,
      item.configured_product_subtotal_pence,
      item.independent_addons_subtotal_pence,
      item.line_total_pence
    into
      stored_quantity,
      stored_base_unit,
      stored_configured_unit,
      stored_configured_subtotal,
      stored_independent_subtotal,
      stored_line_total
    from public.order_items as item
    where item.id = target_item_id;

    if not found then
      continue;
    end if;

    select
      coalesce(sum(adjustment.total_amount_pence)
        filter (where adjustment.scope = 'product_unit'), 0),
      coalesce(sum(adjustment.total_amount_pence)
        filter (where adjustment.scope = 'independent'), 0),
      coalesce(bool_or(
        adjustment.scope = 'product_unit'
        and adjustment.quantity <> stored_quantity
      ), false)
    into
      calculated_product_unit_adjustments,
      calculated_independent_adjustments,
      invalid_product_unit_quantity
    from public.order_item_adjustments as adjustment
    where adjustment.order_item_id = target_item_id;

    select coalesce(bool_or(assembly.quantity <> stored_quantity), false)
      into invalid_assembly_quantity
      from public.order_item_assembly as assembly
      where assembly.order_item_id = target_item_id;

    if invalid_product_unit_quantity
      or invalid_assembly_quantity
      or stored_configured_subtotal::bigint <>
        stored_base_unit::bigint * stored_quantity
        + calculated_product_unit_adjustments
      or stored_configured_unit::bigint * stored_quantity <>
        stored_configured_subtotal
      or stored_independent_subtotal::bigint <>
        calculated_independent_adjustments
      or stored_line_total::bigint <>
        stored_configured_subtotal::bigint + stored_independent_subtotal then
      raise exception 'Order item adjustment snapshots do not reconcile.' using errcode = '23514';
    end if;
  end loop;
  return null;
end;
$$;

create function public.assert_order_snapshot_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_order_ids uuid[] := array[]::uuid[];
  target_order_id uuid;
  candidate_order_id uuid;
  stored_merchandise integer;
  stored_assembly integer;
  stored_payment_requirement text;
  item_count integer;
  calculated_merchandise bigint;
  calculated_assembly bigint;
  calculated_all_cod boolean;
begin
  if tg_table_name = 'orders' then
    if tg_op <> 'INSERT' then
      candidate_order_id := old.id;
      if candidate_order_id is not null
        and not candidate_order_id = any(target_order_ids) then
        target_order_ids := array_append(target_order_ids, candidate_order_id);
      end if;
    end if;
    if tg_op <> 'DELETE' then
      candidate_order_id := new.id;
      if candidate_order_id is not null
        and not candidate_order_id = any(target_order_ids) then
        target_order_ids := array_append(target_order_ids, candidate_order_id);
      end if;
    end if;
  elsif tg_table_name = 'order_items' then
    if tg_op <> 'INSERT' then
      candidate_order_id := old.order_id;
      if candidate_order_id is not null
        and not candidate_order_id = any(target_order_ids) then
        target_order_ids := array_append(target_order_ids, candidate_order_id);
      end if;
    end if;
    if tg_op <> 'DELETE' then
      candidate_order_id := new.order_id;
      if candidate_order_id is not null
        and not candidate_order_id = any(target_order_ids) then
        target_order_ids := array_append(target_order_ids, candidate_order_id);
      end if;
    end if;
  else
    if tg_op <> 'INSERT' then
      select item.order_id
        into candidate_order_id
        from public.order_items as item
        where item.id = old.order_item_id;
      if candidate_order_id is not null
        and not candidate_order_id = any(target_order_ids) then
        target_order_ids := array_append(target_order_ids, candidate_order_id);
      end if;
    end if;
    if tg_op <> 'DELETE' then
      select item.order_id
        into candidate_order_id
        from public.order_items as item
        where item.id = new.order_item_id;
      if candidate_order_id is not null
        and not candidate_order_id = any(target_order_ids) then
        target_order_ids := array_append(target_order_ids, candidate_order_id);
      end if;
    end if;
  end if;

  foreach target_order_id in array target_order_ids loop
    if target_order_id is null
      or not exists (select 1 from public.orders where id = target_order_id) then
      continue;
    end if;

    select
      orders.merchandise_subtotal_pence,
      orders.assembly_total_pence,
      orders.payment_requirement,
      count(items.id),
      coalesce(sum(items.line_total_pence), 0),
      bool_and(items.cod_eligible_at_order)
    into
      stored_merchandise,
      stored_assembly,
      stored_payment_requirement,
      item_count,
      calculated_merchandise,
      calculated_all_cod
    from public.orders as orders
    left join public.order_items as items on items.order_id = orders.id
    where orders.id = target_order_id
    group by orders.id;

    select coalesce(sum(assembly.total_charge_pence), 0)
      into calculated_assembly
      from public.order_items as items
      join public.order_item_assembly as assembly on assembly.order_item_id = items.id
      where items.order_id = target_order_id;

    if item_count = 0
      or calculated_merchandise <> stored_merchandise
      or calculated_assembly <> stored_assembly
      or (
        calculated_all_cod
        and stored_payment_requirement <> 'cod_eligible'
      )
      or (
        not calculated_all_cod
        and stored_payment_requirement <> 'advance_payment_required'
      ) then
      raise exception 'Order snapshot totals or COD eligibility are inconsistent.' using errcode = '23514';
    end if;

    update public.orders
      set snapshot_locked = true
      where id = target_order_id
        and not snapshot_locked;
  end loop;
  return null;
end;
$$;

create constraint trigger order_items_adjustment_totals_check
after insert or update or delete on public.order_items
deferrable initially deferred
for each row execute function public.assert_order_item_snapshot_totals();

create constraint trigger order_item_adjustments_totals_check
after insert or update or delete on public.order_item_adjustments
deferrable initially deferred
for each row execute function public.assert_order_item_snapshot_totals();

create constraint trigger order_item_assembly_item_totals_check
after insert or update or delete on public.order_item_assembly
deferrable initially deferred
for each row execute function public.assert_order_item_snapshot_totals();

create constraint trigger orders_snapshot_totals_check
after insert or update of merchandise_subtotal_pence, assembly_total_pence on public.orders
deferrable initially deferred
for each row execute function public.assert_order_snapshot_totals();

create constraint trigger order_items_snapshot_totals_check
after insert or update or delete on public.order_items
deferrable initially deferred
for each row execute function public.assert_order_snapshot_totals();

create constraint trigger order_item_assembly_snapshot_totals_check
after insert or update or delete on public.order_item_assembly
deferrable initially deferred
for each row execute function public.assert_order_snapshot_totals();

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_configurations enable row level security;
alter table public.order_item_adjustments enable row level security;
alter table public.order_item_assembly enable row level security;
alter table public.order_status_events enable row level security;

revoke all on table public.orders from public, anon, authenticated;
revoke all on table public.order_items from public, anon, authenticated;
revoke all on table public.order_item_configurations from public, anon, authenticated;
revoke all on table public.order_item_adjustments from public, anon, authenticated;
revoke all on table public.order_item_assembly from public, anon, authenticated;
revoke all on table public.order_status_events from public, anon, authenticated;
revoke all on sequence public.order_status_events_id_seq from public, anon, authenticated;

revoke execute on function public.set_order_updated_at() from public, anon, authenticated;
revoke execute on function public.enforce_order_status_transition() from public, anon, authenticated;
revoke execute on function public.record_order_status_event() from public, anon, authenticated;
revoke execute on function public.protect_order_snapshot() from public, anon, authenticated;
revoke execute on function public.protect_order_child_snapshot() from public, anon, authenticated;
revoke execute on function public.protect_order_status_event() from public, anon, authenticated;
revoke execute on function public.assert_order_item_snapshot_totals() from public, anon, authenticated;
revoke execute on function public.assert_order_snapshot_totals() from public, anon, authenticated;

-- The existing allowlist contains the single verified owner identity. Reusing
-- its database predicate does not add any new owner and keeps authorization in
-- one reviewed place. Only SELECT is granted in Phase 6A; Phase 6C must add a
-- column-limited status mutation after reauthorizing the owner server-side.
grant select on table public.orders to authenticated;
grant select on table public.order_items to authenticated;
grant select on table public.order_item_configurations to authenticated;
grant select on table public.order_item_adjustments to authenticated;
grant select on table public.order_item_assembly to authenticated;
grant select on table public.order_status_events to authenticated;

create policy orders_owner_read
on public.orders for select
to authenticated
using (public.is_delivery_zone_owner());

create policy order_items_owner_read
on public.order_items for select
to authenticated
using (public.is_delivery_zone_owner());

create policy order_item_configurations_owner_read
on public.order_item_configurations for select
to authenticated
using (public.is_delivery_zone_owner());

create policy order_item_adjustments_owner_read
on public.order_item_adjustments for select
to authenticated
using (public.is_delivery_zone_owner());

create policy order_item_assembly_owner_read
on public.order_item_assembly for select
to authenticated
using (public.is_delivery_zone_owner());

create policy order_status_events_owner_read
on public.order_status_events for select
to authenticated
using (public.is_delivery_zone_owner());

commit;
