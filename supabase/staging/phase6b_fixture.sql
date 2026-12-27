-- STAGING ONLY: persistent synthetic prerequisites for the Phase 6B runtime
-- and manual concurrency tests. Never run this file against production.
--
-- Operator step: in the SQL editor copy only, replace
-- REPLACE_WITH_BAILEYS_ORDERS_STAGING below with baileys-orders-staging.
-- This is a deliberate human confirmation, not a cryptographic or database-
-- derived verification of the connected Supabase project.
--
-- Persistent statements (committed together at the end):
--   1. UPDATE BF-C999.product_count from 1 to 2.
--   2. INSERT available COD product BF-P998.
--   3. INSERT its GBP base price BF-PR9998.
--   4. INSERT one enabled full-postcode ALLOW rule for SW1A1AA.
--
-- Read-only/non-persistent work:
--   * prerequisite and postcondition SELECT checks in the DO blocks;
--   * the temporary confirmation table and its INSERT (dropped at commit);
--   * the transaction-local request.jwt.claim.sub setting used by the
--     existing delivery-rule audit trigger.
--
-- This fixture creates no order and does not alter BF-P999.

begin;

create temporary table phase6b_staging_confirmation (
  operator_confirmed_project_name text not null
) on commit drop;

insert into phase6b_staging_confirmation (operator_confirmed_project_name)
values ('REPLACE_WITH_BAILEYS_ORDERS_STAGING');

do $$
declare
  confirmed_name text;
  owner_id uuid;
  required_relation text;
  required_role text;
begin
  select confirmation.operator_confirmed_project_name
    into confirmed_name
    from pg_temp.phase6b_staging_confirmation as confirmation;

  if confirmed_name <> 'baileys-orders-staging' then
    raise exception using message =
      'Replace the staging confirmation placeholder in the editor copy.';
  end if;

  if current_setting('server_version_num')::integer < 150000 then
    raise exception 'Phase 6A requires PostgreSQL 15 or later.';
  end if;

  foreach required_role in array array[
    'anon'::text,
    'authenticated'::text,
    'service_role'::text
  ] loop
    if not exists (
      select 1
      from pg_catalog.pg_roles as database_role
      where database_role.rolname = required_role
    ) then
      raise exception 'Required Supabase role % is missing.', required_role;
    end if;
  end loop;

  foreach required_relation in array array[
    'categories'::text,
    'products'::text,
    'product_prices'::text,
    'delivery_zone_admins'::text,
    'delivery_zone_rules'::text,
    'orders'::text,
    'order_items'::text,
    'order_item_configurations'::text,
    'order_item_adjustments'::text,
    'order_item_assembly'::text,
    'order_status_events'::text,
    'order_submission_rate_limits'::text
  ] loop
    if to_regclass('public.' || required_relation) is null then
      raise exception 'Required relation public.% is missing.', required_relation;
    end if;
  end loop;

  if to_regprocedure('auth.uid()') is null
    or to_regprocedure('public.is_delivery_zone_owner()') is null
    or to_regprocedure('public.check_delivery_postcode(text)') is null
    or to_regprocedure(
      'public.consume_order_submission_rate_limit(text[],integer,integer)'
    ) is null
    or to_regprocedure('public.create_cod_order(text,text,jsonb)') is null then
    raise exception 'Required Phase 6A/6B function signatures are missing.';
  end if;

  if (select count(*) from public.categories) <> 1
    or not exists (
      select 1
      from public.categories as category
      where category.id = '6a000000-0000-4000-8000-000000000001'::uuid
        and category.category_code = 'BF-C999'::text
        and category.product_count = 1
        and category.content_status = 'STAGING ONLY'::text
    ) then
    raise exception 'The exact synthetic BF-C999 prerequisite is missing.';
  end if;

  if (select count(*) from public.products) <> 1
    or not exists (
      select 1
      from public.products as product
      where product.id = '6a000000-0000-4000-8000-000000000002'::uuid
        and product.product_code = 'BF-P999'::text
        and product.name = 'Phase 6A Runtime Product'::text
        and not product.import_ready
        and product.availability = 'out_of_stock'::text
        and product.cod_eligible
    ) then
    raise exception 'The exact synthetic BF-P999 prerequisite is missing.';
  end if;

  if exists (select 1 from public.product_prices)
    or exists (select 1 from public.delivery_zone_rules) then
    raise exception 'Staging prices and delivery rules must be empty.';
  end if;

  if (select count(*) from auth.users) <> 1 then
    raise exception 'Exactly one dedicated staging Auth user is required.';
  end if;

  select owner.user_id
    into owner_id
    from public.delivery_zone_admins as owner
    join auth.users as auth_user on auth_user.id = owner.user_id;
  if owner_id is null
    or (select count(*) from public.delivery_zone_admins) <> 1 then
    raise exception 'Exactly one valid staging delivery owner is required.';
  end if;

  if exists (select 1 from public.orders)
    or exists (select 1 from public.order_items)
    or exists (select 1 from public.order_item_configurations)
    or exists (select 1 from public.order_item_adjustments)
    or exists (select 1 from public.order_item_assembly)
    or exists (select 1 from public.order_status_events)
    or exists (select 1 from public.order_submission_rate_limits) then
    raise exception 'Order and limiter tables must be empty before fixture setup.';
  end if;

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  if auth.uid() is distinct from owner_id then
    raise exception 'The transaction-local staging owner context was not established.';
  end if;
end;
$$;

update public.categories as category
set product_count = 2
where category.id = '6a000000-0000-4000-8000-000000000001'::uuid
  and category.category_code = 'BF-C999'::text;

insert into public.products (
  id,
  product_code,
  section,
  subcategory_collection,
  name,
  slug,
  canonical_path,
  primary_category_id,
  h1,
  primary_keyword,
  secondary_keywords,
  seo_title,
  seo_title_length,
  meta_description,
  meta_description_length,
  short_description,
  full_description,
  key_features,
  confirmed_specs,
  raw_variants_addons,
  internal_link_targets,
  faq_prompts,
  technical_notes,
  source_url_1,
  source_url_2,
  seo_status,
  content_risk,
  pricing_basis,
  from_price_pence,
  pricing_notes,
  pricing_source_product_name,
  seo_qa_status,
  import_ready,
  availability,
  cod_eligible
) values (
  '6b000000-0000-4000-8000-000000000001'::uuid,
  'BF-P998'::text,
  'Beds'::text,
  'Synthetic staging fixtures'::text,
  'Phase 6B COD Runtime Product'::text,
  'phase-6b-cod-runtime-product'::text,
  '/products/phase-6b-cod-runtime-product/'::text,
  '6a000000-0000-4000-8000-000000000001'::uuid,
  'Phase 6B COD Runtime Product'::text,
  'synthetic staging COD product'::text,
  'not production catalogue data'::text,
  'Synthetic Phase 6B COD Runtime Product'::text,
  length('Synthetic Phase 6B COD Runtime Product'::text)::smallint,
  'Synthetic non-production product used only for Phase 6B database tests.'::text,
  length(
    'Synthetic non-production product used only for Phase 6B database tests.'::text
  )::smallint,
  'Not customer-facing.'::text,
  'This synthetic product exists only for disposable staging order tests.'::text,
  'No commercial features.'::text,
  'No production specification.'::text,
  null::text,
  'None'::text,
  'None'::text,
  'Delete with the disposable staging project.'::text,
  null::text,
  null::text,
  'STAGING ONLY'::text,
  'Synthetic record'::text,
  'Base price'::text,
  25000::integer,
  'Synthetic fixed GBP test price.'::text,
  'Phase 6B COD Runtime Product'::text,
  'NOT FOR PUBLICATION'::text,
  false,
  'available'::text,
  true
);

insert into public.product_prices (
  id,
  price_code,
  product_id,
  pricing_basis,
  price_key,
  price_label,
  price_pence,
  from_price_pence,
  currency_code
) values (
  '6b000000-0000-4000-8000-000000000002'::uuid,
  'BF-PR9998'::text,
  '6b000000-0000-4000-8000-000000000001'::uuid,
  'Base price'::text,
  'base'::text,
  'Synthetic staging base price'::text,
  25000::integer,
  25000::integer,
  'GBP'::text
);

insert into public.delivery_zone_rules (
  id,
  match_type,
  normalized_pattern,
  decision,
  enabled,
  description,
  notes
) values (
  '6b000000-0000-4000-8000-000000000003'::uuid,
  'full_postcode'::text,
  'SW1A1AA'::text,
  'allow'::text,
  true,
  'Phase 6B staging-only SW1A1AA allow rule'::text,
  'Synthetic rule for disposable staging runtime tests only.'::text
);

do $$
begin
  if public.check_delivery_postcode('SW1A1AA'::text) is distinct from 'eligible'::text then
    raise exception 'check_delivery_postcode(text) did not accept SW1A1AA.';
  end if;

  if not exists (
    select 1
    from public.products as product
    join public.product_prices as price on price.product_id = product.id
    where product.id = '6b000000-0000-4000-8000-000000000001'::uuid
      and product.product_code = 'BF-P998'::text
      and product.availability = 'available'::text
      and product.cod_eligible
      and price.id = '6b000000-0000-4000-8000-000000000002'::uuid
      and price.price_code = 'BF-PR9998'::text
      and price.price_pence = 25000::integer
      and price.currency_code = 'GBP'::text
  ) then
    raise exception 'The synthetic Phase 6B product price is incomplete.';
  end if;

  if not exists (
    select 1
    from public.products as product
    where product.id = '6a000000-0000-4000-8000-000000000002'::uuid
      and product.product_code = 'BF-P999'::text
      and product.availability = 'out_of_stock'::text
  ) then
    raise exception 'BF-P999 was not preserved.';
  end if;
end;
$$;

commit;
