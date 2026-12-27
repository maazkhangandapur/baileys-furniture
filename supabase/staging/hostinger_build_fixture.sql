-- STAGING ONLY: make the existing synthetic Phase 6A/6B catalogue sufficient
-- for Next.js Cache Components build-time route validation.
--
-- Run this only after phase6b_fixture.sql has completed successfully in the
-- disposable baileys-orders-staging project. Never run it in production.
--
-- Operator step: in the SQL editor copy only, replace
-- REPLACE_WITH_BAILEYS_ORDERS_STAGING below with baileys-orders-staging.
-- Keep the repository placeholder unchanged.
--
-- Persistent statements (committed together at the end):
--   1. Make synthetic category BF-C999 an eligible public/sitemap route.
--   2. Add a zero-value synthetic base price for unavailable BF-P999 so the
--      product page selected by generateStaticParams can be fully validated.
--
-- This does not change product availability, COD eligibility, authentication,
-- delivery restrictions, order-placement settings, or production data. The
-- staging deployment must still use STAGING_DEPLOYMENT=true, Basic Auth, and
-- ORDER_PLACEMENT_ENABLED=false. Deployment-level noindex protections remain
-- mandatory and override the synthetic category's schema-required index flag.

begin;

create temporary table hostinger_build_staging_confirmation (
  operator_confirmed_project_name text not null
) on commit drop;

insert into hostinger_build_staging_confirmation (
  operator_confirmed_project_name
) values ('REPLACE_WITH_BAILEYS_ORDERS_STAGING');

do $$
declare
  confirmed_name text;
begin
  select confirmation.operator_confirmed_project_name
    into confirmed_name
    from pg_temp.hostinger_build_staging_confirmation as confirmation;

  if confirmed_name <> 'baileys-orders-staging' then
    raise exception using message =
      'Replace the staging confirmation placeholder in the editor copy.';
  end if;

  if (select count(*) from public.categories) <> 1
    or not exists (
      select 1
      from public.categories as category
      where category.id = '6a000000-0000-4000-8000-000000000001'::uuid
        and category.category_code = 'BF-C999'::text
        and category.url_path = '/phase-6a-staging-fixture/'::text
        and category.route_status = 'FUTURE'::text
        and not category.launch_indexable
        and not category.include_in_sitemap
        and category.robots_directive = 'noindex,follow'::text
        and category.content_status = 'STAGING ONLY'::text
    ) then
    raise exception 'The exact private synthetic BF-C999 prerequisite is missing.';
  end if;

  if (select count(*) from public.products) <> 2
    or exists (
      select 1
      from public.products as product
      where product.product_code not in ('BF-P998'::text, 'BF-P999'::text)
        or product.seo_status <> 'STAGING ONLY'::text
        or product.import_ready
    )
    or not exists (
      select 1
      from public.products as product
      where product.id = '6a000000-0000-4000-8000-000000000002'::uuid
        and product.product_code = 'BF-P999'::text
        and product.slug = 'phase-6a-runtime-product'::text
        and product.pricing_basis = 'Base price'::text
        and product.from_price_pence = 0
        and product.availability = 'out_of_stock'::text
        and product.cod_eligible
        and not product.import_ready
    )
    or not exists (
      select 1
      from public.products as product
      where product.id = '6b000000-0000-4000-8000-000000000001'::uuid
        and product.product_code = 'BF-P998'::text
        and product.availability = 'available'::text
        and product.cod_eligible
        and not product.import_ready
    ) then
    raise exception 'The exact synthetic Phase 6A/6B product prerequisites are missing.';
  end if;

  if (select count(*) from public.product_prices) <> 1
    or not exists (
      select 1
      from public.product_prices as price
      where price.id = '6b000000-0000-4000-8000-000000000002'::uuid
        and price.price_code = 'BF-PR9998'::text
        and price.product_id = '6b000000-0000-4000-8000-000000000001'::uuid
        and price.price_key = 'base'::text
        and price.price_pence = 25000
        and price.currency_code = 'GBP'::text
    ) then
    raise exception 'The exact synthetic Phase 6B price prerequisite is missing.';
  end if;
end;
$$;

update public.categories as category
set route_status = 'ACTIVE'::text,
    launch_indexable = true,
    include_in_sitemap = true,
    robots_directive = 'index,follow'::text
where category.id = '6a000000-0000-4000-8000-000000000001'::uuid
  and category.category_code = 'BF-C999'::text;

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
  '6c000000-0000-4000-8000-000000000001'::uuid,
  'BF-PR9999'::text,
  '6a000000-0000-4000-8000-000000000002'::uuid,
  'Base price'::text,
  'base'::text,
  'Synthetic staging build-validation price'::text,
  0::integer,
  0::integer,
  'GBP'::text
);

do $$
begin
  if (
    select count(*)
    from public.categories as category
    where category.route_status = 'ACTIVE'::text
      and category.launch_indexable
      and category.include_in_sitemap
  ) <> 1
    or not exists (
      select 1
      from public.categories as category
      where category.category_code = 'BF-C999'::text
        and category.content_status = 'STAGING ONLY'::text
        and category.robots_directive = 'index,follow'::text
    ) then
    raise exception 'BF-C999 did not become the single eligible staging route.';
  end if;

  if (select count(*) from public.product_prices) <> 2
    or not exists (
      select 1
      from public.product_prices as price
      where price.id = '6c000000-0000-4000-8000-000000000001'::uuid
        and price.price_code = 'BF-PR9999'::text
        and price.product_id = '6a000000-0000-4000-8000-000000000002'::uuid
        and price.pricing_basis = 'Base price'::text
        and price.price_key = 'base'::text
        and price.price_pence = 0
        and price.from_price_pence = 0
        and price.currency_code = 'GBP'::text
    ) then
    raise exception 'BF-P999 did not receive the synthetic validation price.';
  end if;

  if not exists (
    select 1
    from public.products as product
    where product.product_code = 'BF-P999'::text
      and product.availability = 'out_of_stock'::text
      and product.cod_eligible
      and not product.import_ready
  ) then
    raise exception 'BF-P999 availability or safety flags changed unexpectedly.';
  end if;
end;
$$;

commit;
