begin;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  category_code text not null,
  parent_id uuid,
  section text not null,
  page_level text not null,
  label text not null,
  slug text not null,
  url_path text not null,
  route_status text not null,
  launch_indexable boolean not null,
  include_in_sitemap boolean not null,
  robots_directive text not null,
  product_count integer not null,
  primary_keyword text not null,
  secondary_keywords text not null,
  search_intent text not null,
  seo_title text not null,
  seo_title_length smallint not null,
  meta_description text not null,
  meta_description_length smallint not null,
  h1 text not null,
  intro_copy text not null,
  below_grid_copy text not null,
  content_sections text not null,
  internal_links text not null,
  faq text not null,
  breadcrumb text not null,
  schema_recommendation text not null,
  canonical_indexation_rule text not null,
  implementation_notes text not null,
  content_status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_category_code_key unique (category_code),
  constraint categories_slug_key unique (slug),
  constraint categories_url_path_key unique (url_path),
  constraint categories_parent_id_fkey
    foreign key (parent_id) references public.categories (id) on delete restrict,
  constraint categories_category_code_format_check
    check (category_code ~ '^BF-C[0-9]{3}$'),
  constraint categories_parent_not_self_check check (parent_id is null or parent_id <> id),
  constraint categories_section_check check (
    section in (
      'Beds',
      'Mattresses',
      'Wardrobes',
      'Sofas',
      'Sofa Beds',
      'Dining Tables',
      'Occasional Furniture'
    )
  ),
  constraint categories_page_level_check check (
    page_level in (
      'Main Category',
      'Subcategory',
      'Type Subcategory',
      'Size Landing Page',
      'Type Landing Page',
      'Collection Page',
      'Filter / Future Landing'
    )
  ),
  constraint categories_slug_format_check
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint categories_url_path_format_check
    check (url_path ~ '^/([a-z0-9]+(-[a-z0-9]+)*/)+$'),
  constraint categories_route_status_check check (route_status in ('ACTIVE', 'FUTURE')),
  constraint categories_robots_directive_check
    check (robots_directive in ('index,follow', 'noindex,follow')),
  constraint categories_product_count_check check (product_count >= 0),
  constraint categories_seo_title_length_check check (seo_title_length >= 0),
  constraint categories_meta_description_length_check check (meta_description_length >= 0),
  constraint categories_sitemap_requires_indexable_check
    check (not include_in_sitemap or launch_indexable),
  constraint categories_indexable_requires_active_check
    check (not launch_indexable or route_status = 'ACTIVE'),
  constraint categories_robots_matches_indexability_check
    check (
      (launch_indexable and robots_directive = 'index,follow')
      or (not launch_indexable and robots_directive = 'noindex,follow')
    )
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  product_code text not null,
  section text not null,
  subcategory_collection text not null,
  name text not null,
  slug text not null,
  canonical_path text not null,
  primary_category_id uuid not null,
  h1 text not null,
  primary_keyword text not null,
  secondary_keywords text not null,
  seo_title text not null,
  seo_title_length smallint not null,
  meta_description text not null,
  meta_description_length smallint not null,
  short_description text not null,
  full_description text not null,
  key_features text not null,
  confirmed_specs text not null,
  raw_variants_addons text,
  internal_link_targets text not null,
  faq_prompts text not null,
  technical_notes text,
  source_url_1 text,
  source_url_2 text,
  seo_status text not null,
  content_risk text,
  pricing_basis text not null,
  from_price_pence integer not null,
  pricing_notes text,
  pricing_source_product_name text not null,
  seo_qa_status text not null,
  import_ready boolean not null,
  availability text not null default 'available',
  cod_eligible boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_product_code_key unique (product_code),
  constraint products_slug_key unique (slug),
  constraint products_canonical_path_key unique (canonical_path),
  constraint products_primary_category_id_fkey
    foreign key (primary_category_id) references public.categories (id) on delete restrict,
  constraint products_product_code_format_check
    check (product_code ~ '^BF-P[0-9]{3}$'),
  constraint products_section_check check (
    section in (
      'Beds',
      'Mattresses',
      'Wardrobes',
      'Sofas',
      'Sofa Beds',
      'Dining Tables',
      'Occasional Furniture'
    )
  ),
  constraint products_slug_format_check
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint products_canonical_path_check
    check (canonical_path = '/products/' || slug || '/'),
  constraint products_seo_title_length_check check (seo_title_length >= 0),
  constraint products_meta_description_length_check check (meta_description_length >= 0),
  constraint products_pricing_basis_check
    check (pricing_basis in ('Base price', 'Size-based', 'Set-size based')),
  constraint products_from_price_pence_check check (from_price_pence >= 0),
  constraint products_availability_check
    check (availability in ('available', 'out_of_stock'))
);

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  relation_code text not null,
  product_id uuid not null,
  category_id uuid not null,
  relation_role text not null,
  show_in_listing boolean not null,
  launch_active boolean not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_categories_relation_code_key unique (relation_code),
  constraint product_categories_product_category_role_key
    unique (product_id, category_id, relation_role),
  constraint product_categories_product_id_fkey
    foreign key (product_id) references public.products (id) on delete cascade,
  constraint product_categories_category_id_fkey
    foreign key (category_id) references public.categories (id) on delete cascade,
  constraint product_categories_relation_code_format_check
    check (relation_code ~ '^BF-PC[0-9]{4}$'),
  constraint product_categories_relation_role_check check (
    relation_role in (
      'PRIMARY_CATEGORY',
      'SECTION',
      'SIZE_COLLECTION',
      'TYPE_COLLECTION',
      'FUTURE_TYPE_COLLECTION'
    )
  )
);

create table public.product_options (
  id uuid primary key default gen_random_uuid(),
  option_group_code text not null,
  product_id uuid not null,
  product_model text not null,
  option_kind text not null,
  group_name text,
  display_order smallint not null,
  creates_separate_url boolean not null,
  raw_configuration_source text,
  implementation_rule text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_options_option_group_code_key unique (option_group_code),
  constraint product_options_product_group_key unique (product_id, group_name),
  constraint product_options_product_id_fkey
    foreign key (product_id) references public.products (id) on delete cascade,
  constraint product_options_option_group_code_format_check
    check (option_group_code ~ '^BF-OG[0-9]{4}$'),
  constraint product_options_product_model_check
    check (product_model in ('Simple product', 'Variants only', 'Add-ons only', 'Variants + Add-ons')),
  constraint product_options_option_kind_check
    check (option_kind in ('VARIANT', 'ADDON', 'NONE')),
  constraint product_options_group_name_check check (
    (option_kind = 'NONE' and group_name is null)
    or (option_kind in ('VARIANT', 'ADDON') and group_name is not null)
  ),
  constraint product_options_display_order_check check (display_order > 0),
  constraint product_options_no_separate_url_check check (not creates_separate_url)
);

create table public.product_option_values (
  id uuid primary key default gen_random_uuid(),
  option_group_id uuid not null,
  value_key text not null,
  label text not null,
  display_order smallint not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_option_values_option_group_value_key_key
    unique (option_group_id, value_key),
  constraint product_option_values_option_group_display_order_key
    unique (option_group_id, display_order),
  constraint product_option_values_option_group_id_fkey
    foreign key (option_group_id) references public.product_options (id) on delete cascade,
  constraint product_option_values_value_key_format_check
    check (value_key ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
  constraint product_option_values_label_check check (length(btrim(label)) > 0),
  constraint product_option_values_display_order_check check (display_order > 0)
);

create table public.product_prices (
  id uuid primary key default gen_random_uuid(),
  price_code text not null,
  product_id uuid not null,
  pricing_basis text not null,
  price_key text not null,
  price_label text not null,
  price_pence integer not null,
  from_price_pence integer not null,
  currency_code text not null default 'GBP',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_prices_price_code_key unique (price_code),
  constraint product_prices_product_price_key_key unique (product_id, price_key),
  constraint product_prices_product_id_fkey
    foreign key (product_id) references public.products (id) on delete cascade,
  constraint product_prices_price_code_format_check
    check (price_code ~ '^BF-PR[0-9]{4}$'),
  constraint product_prices_pricing_basis_check
    check (pricing_basis in ('Base price', 'Size-based', 'Set-size based')),
  constraint product_prices_price_key_check check (
    price_key in (
      'base',
      'single',
      'small_double',
      'double',
      'king_size',
      '2_seater',
      '4_seater',
      '6_seater'
    )
  ),
  constraint product_prices_price_pence_check check (price_pence >= 0),
  constraint product_prices_from_price_pence_check check (from_price_pence >= 0),
  constraint product_prices_from_not_above_price_check check (from_price_pence <= price_pence),
  constraint product_prices_currency_code_check check (currency_code = 'GBP')
);

create table public.bed_addons (
  id uuid primary key default gen_random_uuid(),
  addon_price_code text not null,
  addon_group text not null,
  target_product_id uuid,
  linked_product_id uuid,
  option_name text not null,
  option_detail text,
  size text,
  price_pence integer not null,
  currency_code text not null default 'GBP',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bed_addons_addon_price_code_key unique (addon_price_code),
  constraint bed_addons_target_product_id_fkey
    foreign key (target_product_id) references public.products (id) on delete cascade,
  constraint bed_addons_linked_product_id_fkey
    foreign key (linked_product_id) references public.products (id) on delete restrict,
  constraint bed_addons_addon_price_code_format_check
    check (addon_price_code ~ '^BF-BA[0-9]{4}$'),
  constraint bed_addons_addon_group_check check (
    addon_group in (
      'Standard Mattress Add-on',
      'Divan Storage Upgrade',
      'Divan Headboard',
      'Bunk Mattress Package',
      'Luxury Ottoman Storage'
    )
  ),
  constraint bed_addons_size_check
    check (size is null or size in ('Single', 'Small Double', 'Double', 'King Size')),
  constraint bed_addons_price_pence_check check (price_pence >= 0),
  constraint bed_addons_currency_code_check check (currency_code = 'GBP'),
  constraint bed_addons_distinct_product_roles_check check (
    target_product_id is null
    or linked_product_id is null
    or target_product_id <> linked_product_id
  )
);

create table public.material_price_adjustments (
  id uuid primary key default gen_random_uuid(),
  adjustment_code text not null,
  product_id uuid not null,
  material text not null,
  size text not null,
  adjustment_pence integer not null,
  currency_code text not null default 'GBP',
  notes text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint material_price_adjustments_adjustment_code_key unique (adjustment_code),
  constraint material_price_adjustments_product_material_size_key
    unique (product_id, material, size),
  constraint material_price_adjustments_product_id_fkey
    foreign key (product_id) references public.products (id) on delete cascade,
  constraint material_price_adjustments_adjustment_code_format_check
    check (adjustment_code ~ '^BF-MA[0-9]{4}$'),
  constraint material_price_adjustments_material_check
    check (material in ('Crush Velvet', 'Plush Velvet', 'Linen Fabric', 'Linen', 'Suede')),
  constraint material_price_adjustments_size_check
    check (size in ('Single', 'Small Double', 'Double', 'King Size')),
  constraint material_price_adjustments_adjustment_pence_check check (adjustment_pence >= 0),
  constraint material_price_adjustments_currency_code_check check (currency_code = 'GBP')
);

create table public.wardrobe_addons (
  id uuid primary key default gen_random_uuid(),
  wardrobe_addon_code text not null,
  collection text not null,
  complete_set_product_id uuid not null,
  addon_product_id uuid not null,
  addon_item text not null,
  addon_price_pence integer not null,
  currency_code text not null default 'GBP',
  quantity_rule text not null,
  finish_rule text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wardrobe_addons_wardrobe_addon_code_key unique (wardrobe_addon_code),
  constraint wardrobe_addons_complete_set_addon_key
    unique (complete_set_product_id, addon_product_id),
  constraint wardrobe_addons_complete_set_product_id_fkey
    foreign key (complete_set_product_id) references public.products (id) on delete cascade,
  constraint wardrobe_addons_addon_product_id_fkey
    foreign key (addon_product_id) references public.products (id) on delete restrict,
  constraint wardrobe_addons_wardrobe_addon_code_format_check
    check (wardrobe_addon_code ~ '^BF-WA[0-9]{4}$'),
  constraint wardrobe_addons_products_differ_check
    check (complete_set_product_id <> addon_product_id),
  constraint wardrobe_addons_addon_price_pence_check check (addon_price_pence >= 0),
  constraint wardrobe_addons_currency_code_check check (currency_code = 'GBP')
);

create table public.fixed_components (
  id uuid primary key default gen_random_uuid(),
  fixed_component_code text not null,
  product_id uuid not null,
  component text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fixed_components_fixed_component_code_key unique (fixed_component_code),
  constraint fixed_components_product_component_key unique (product_id, component),
  constraint fixed_components_product_id_fkey
    foreign key (product_id) references public.products (id) on delete cascade,
  constraint fixed_components_fixed_component_code_format_check
    check (fixed_component_code ~ '^BF-FC[0-9]{4}$')
);

create index categories_parent_id_idx on public.categories (parent_id);
create index categories_section_idx on public.categories (section);
create index categories_launch_visibility_idx
  on public.categories (route_status, launch_indexable, include_in_sitemap);

create index products_primary_category_id_idx on public.products (primary_category_id);
create index products_section_idx on public.products (section);
create index products_availability_idx on public.products (availability);
create index products_cod_eligible_idx
  on public.products (cod_eligible)
  where cod_eligible is true;

create index product_categories_category_listing_idx
  on public.product_categories (category_id, launch_active, show_in_listing);

create index product_options_product_display_idx
  on public.product_options (product_id, display_order);
create index product_options_kind_idx on public.product_options (option_kind);

create index product_option_values_active_display_idx
  on public.product_option_values (option_group_id, display_order)
  where is_active;

create index bed_addons_target_product_id_idx on public.bed_addons (target_product_id);
create index bed_addons_linked_product_id_idx on public.bed_addons (linked_product_id);
create index bed_addons_group_idx on public.bed_addons (addon_group);

create index wardrobe_addons_addon_product_id_idx
  on public.wardrobe_addons (addon_product_id);

create function public.set_catalogue_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger categories_set_updated_at
before update on public.categories
for each row execute function public.set_catalogue_updated_at();

create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_catalogue_updated_at();

create trigger product_categories_set_updated_at
before update on public.product_categories
for each row execute function public.set_catalogue_updated_at();

create trigger product_options_set_updated_at
before update on public.product_options
for each row execute function public.set_catalogue_updated_at();

create trigger product_option_values_set_updated_at
before update on public.product_option_values
for each row execute function public.set_catalogue_updated_at();

create trigger product_prices_set_updated_at
before update on public.product_prices
for each row execute function public.set_catalogue_updated_at();

create trigger bed_addons_set_updated_at
before update on public.bed_addons
for each row execute function public.set_catalogue_updated_at();

create trigger material_price_adjustments_set_updated_at
before update on public.material_price_adjustments
for each row execute function public.set_catalogue_updated_at();

create trigger wardrobe_addons_set_updated_at
before update on public.wardrobe_addons
for each row execute function public.set_catalogue_updated_at();

create trigger fixed_components_set_updated_at
before update on public.fixed_components
for each row execute function public.set_catalogue_updated_at();

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_categories enable row level security;
alter table public.product_options enable row level security;
alter table public.product_option_values enable row level security;
alter table public.product_prices enable row level security;
alter table public.bed_addons enable row level security;
alter table public.material_price_adjustments enable row level security;
alter table public.wardrobe_addons enable row level security;
alter table public.fixed_components enable row level security;

revoke all on table public.categories from anon, authenticated;
revoke all on table public.products from anon, authenticated;
revoke all on table public.product_categories from anon, authenticated;
revoke all on table public.product_options from anon, authenticated;
revoke all on table public.product_option_values from anon, authenticated;
revoke all on table public.product_prices from anon, authenticated;
revoke all on table public.bed_addons from anon, authenticated;
revoke all on table public.material_price_adjustments from anon, authenticated;
revoke all on table public.wardrobe_addons from anon, authenticated;
revoke all on table public.fixed_components from anon, authenticated;

grant select on table public.categories to anon, authenticated;
grant select on table public.products to anon, authenticated;
grant select on table public.product_categories to anon, authenticated;
grant select on table public.product_options to anon, authenticated;
grant select on table public.product_option_values to anon, authenticated;
grant select on table public.product_prices to anon, authenticated;
grant select on table public.bed_addons to anon, authenticated;
grant select on table public.material_price_adjustments to anon, authenticated;
grant select on table public.wardrobe_addons to anon, authenticated;
grant select on table public.fixed_components to anon, authenticated;

revoke execute on function public.set_catalogue_updated_at() from public, anon, authenticated;

create policy categories_public_read
on public.categories for select
to anon, authenticated
using (route_status = 'ACTIVE' and launch_indexable);

create policy products_public_read
on public.products for select
to anon, authenticated
using (true);

create policy product_categories_public_read
on public.product_categories for select
to anon, authenticated
using (
  launch_active
  and exists (
    select 1
    from public.categories as category
    where category.id = product_categories.category_id
      and category.route_status = 'ACTIVE'
      and category.launch_indexable
  )
);

create policy product_options_public_read
on public.product_options for select
to anon, authenticated
using (true);

create policy product_option_values_public_read
on public.product_option_values for select
to anon, authenticated
using (is_active);

create policy product_prices_public_read
on public.product_prices for select
to anon, authenticated
using (true);

create policy bed_addons_public_read
on public.bed_addons for select
to anon, authenticated
using (true);

create policy material_price_adjustments_public_read
on public.material_price_adjustments for select
to anon, authenticated
using (true);

create policy wardrobe_addons_public_read
on public.wardrobe_addons for select
to anon, authenticated
using (true);

create policy fixed_components_public_read
on public.fixed_components for select
to anon, authenticated
using (true);

commit;
