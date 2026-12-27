-- Non-mutating Phase 6A staging preflight. Run after the six migrations and
-- the staging seed, but before orders_phase6a_runtime.sql. The DO block uses
-- SELECT-only checks and the outer transaction always rolls back.

begin;

do $$
declare
  required_relation text;
  required_role text;
begin
  raise notice 'PostgreSQL server version: %', current_setting('server_version');

  if current_setting('server_version_num')::integer < 150000 then
    raise exception 'UNIQUE NULLS NOT DISTINCT requires PostgreSQL 15 or later.';
  end if;

  foreach required_role in array array['anon', 'authenticated'] loop
    if not exists (
      select 1
      from pg_catalog.pg_roles as database_role
      where database_role.rolname = required_role
    ) then
      raise exception 'Required Supabase role % is missing.', required_role;
    end if;
    if not pg_has_role(current_user, required_role, 'SET') then
      raise exception 'The current test runner cannot SET ROLE to %.', required_role;
    end if;
  end loop;

  foreach required_relation in array array[
    'categories',
    'products',
    'delivery_zone_admins',
    'delivery_zone_rules',
    'orders',
    'order_items',
    'order_item_configurations',
    'order_item_adjustments',
    'order_item_assembly',
    'order_status_events'
  ] loop
    if to_regclass('public.' || required_relation) is null then
      raise exception 'Required relation public.% is missing.', required_relation;
    end if;
  end loop;

  if to_regprocedure('auth.uid()') is null then
    raise exception 'Supabase Auth function auth.uid() is missing.';
  end if;
  if to_regprocedure('public.is_delivery_zone_owner()') is null then
    raise exception 'Owner authorization function is missing.';
  end if;

  if not exists (
    select 1
    from public.products as product
    where product.id = '6a000000-0000-4000-8000-000000000002'
      and product.product_code = 'BF-P999'
      and product.name = 'Phase 6A Runtime Product'
      and not product.import_ready
      and product.availability = 'out_of_stock'
  ) then
    raise exception 'The synthetic staging catalogue product is missing or changed.';
  end if;

  if (select count(*) from public.categories) <> 1
    or (select count(*) from public.products) <> 1 then
    raise exception 'Only the minimal synthetic category and product are expected.';
  end if;

  if (select count(*) from auth.users) <> 1 then
    raise exception 'Exactly one dedicated staging Auth user is required.';
  end if;

  if (
    select count(*)
    from public.delivery_zone_admins as owner
    join auth.users as auth_user on auth_user.id = owner.user_id
  ) <> 1 then
    raise exception 'Exactly one valid staging owner identity is required.';
  end if;

  if exists (select 1 from public.delivery_zone_rules) then
    raise exception 'Delivery-zone rules are not required for the Phase 6A runtime test.';
  end if;

  if exists (select 1 from public.orders)
    or exists (select 1 from public.order_items)
    or exists (select 1 from public.order_item_configurations)
    or exists (select 1 from public.order_item_adjustments)
    or exists (select 1 from public.order_item_assembly)
    or exists (select 1 from public.order_status_events) then
    raise exception 'Order tables must be empty before the rollback runtime test.';
  end if;
end;
$$;

rollback;
