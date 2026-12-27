-- STAGING ONLY: minimal persistent prerequisites for the Phase 6A runtime test.
--
-- Preconditions:
--   1. The five migrations preceding 202610130003 have been applied in order.
--   2. A dedicated test user has been created in this staging project's
--      Authentication > Users page.
--   3. Replace the all-zero owner UUID below with that staging user's UUID.
--
-- This file intentionally contains no password, token, API key, customer PII,
-- production owner UUID, production catalogue row, or delivery-zone rule.
-- It refuses to run unless the relevant staging tables are empty.

begin;

create temporary table phase6a_staging_context (
  confirmed_project_name text not null,
  owner_user_id uuid not null
) on commit drop;

insert into phase6a_staging_context (confirmed_project_name, owner_user_id)
values (
  'baileys-orders-staging',
  '00000000-0000-0000-0000-000000000000'
);

do $$
declare
  target_name text;
  target_owner_id uuid;
begin
  select context.confirmed_project_name, context.owner_user_id
    into target_name, target_owner_id
    from pg_temp.phase6a_staging_context as context;

  if target_name <> 'baileys-orders-staging' then
    raise exception 'The staging project confirmation was not supplied.';
  end if;
  if target_owner_id = '00000000-0000-0000-0000-000000000000' then
    raise exception 'Replace the placeholder with the staging Auth user UUID.';
  end if;
  if not exists (
    select 1
    from auth.users as auth_user
    where auth_user.id = target_owner_id
  ) then
    raise exception 'The supplied owner UUID is not a user in this Supabase project.';
  end if;
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Exactly one dedicated staging Auth user must exist.';
  end if;
  if exists (select 1 from public.categories)
    or exists (select 1 from public.products)
    or exists (select 1 from public.delivery_zone_admins)
    or exists (select 1 from public.delivery_zone_rules) then
    raise exception 'The staging prerequisite tables must be empty before seeding.';
  end if;
end;
$$;

insert into public.categories (
  id,
  category_code,
  parent_id,
  section,
  page_level,
  label,
  slug,
  url_path,
  route_status,
  launch_indexable,
  include_in_sitemap,
  robots_directive,
  product_count,
  primary_keyword,
  secondary_keywords,
  search_intent,
  seo_title,
  seo_title_length,
  meta_description,
  meta_description_length,
  h1,
  intro_copy,
  below_grid_copy,
  content_sections,
  internal_links,
  faq,
  breadcrumb,
  schema_recommendation,
  canonical_indexation_rule,
  implementation_notes,
  content_status
) values (
  '6a000000-0000-4000-8000-000000000001',
  'BF-C999',
  null,
  'Beds',
  'Main Category',
  'Phase 6A staging fixture',
  'phase-6a-staging-fixture',
  '/phase-6a-staging-fixture/',
  'FUTURE',
  false,
  false,
  'noindex,follow',
  1,
  'synthetic staging fixture',
  'not production catalogue data',
  'Database runtime testing only',
  'Synthetic Phase 6A staging fixture',
  length('Synthetic Phase 6A staging fixture'),
  'Synthetic non-production category used only for database runtime tests.',
  length('Synthetic non-production category used only for database runtime tests.'),
  'Synthetic Phase 6A staging fixture',
  'Not customer-facing and not copied from production.',
  'Not customer-facing and not copied from production.',
  'None',
  'None',
  'None',
  'Staging > Phase 6A fixture',
  'None',
  'Never index this synthetic staging fixture.',
  'Delete with the disposable staging project.',
  'STAGING ONLY'
);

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
  '6a000000-0000-4000-8000-000000000002',
  'BF-P999',
  'Beds',
  'Synthetic staging fixtures',
  'Phase 6A Runtime Product',
  'phase-6a-runtime-product',
  '/products/phase-6a-runtime-product/',
  '6a000000-0000-4000-8000-000000000001',
  'Phase 6A Runtime Product',
  'synthetic staging product',
  'not production catalogue data',
  'Synthetic Phase 6A Runtime Product',
  length('Synthetic Phase 6A Runtime Product'),
  'Synthetic non-production product used only for database runtime tests.',
  length('Synthetic non-production product used only for database runtime tests.'),
  'Not customer-facing.',
  'This record exists only to satisfy the order-item catalogue foreign key.',
  'No commercial features.',
  'No production specification.',
  null,
  'None',
  'None',
  'Delete with the disposable staging project.',
  null,
  null,
  'STAGING ONLY',
  'Synthetic record',
  'Base price',
  0,
  'Synthetic zero value; runtime orders use explicit snapshot fixtures.',
  'Synthetic Phase 6A Runtime Product',
  'NOT FOR PUBLICATION',
  false,
  'out_of_stock',
  true
);

insert into public.delivery_zone_admins (user_id)
select context.owner_user_id
from pg_temp.phase6a_staging_context as context;

commit;
