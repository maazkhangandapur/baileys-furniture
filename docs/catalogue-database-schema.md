# Catalogue database schema

This document describes the catalogue schema defined by:

- `supabase/migrations/202610110001_catalogue_foundation.sql`
- `supabase/migrations/202610110002_allow_none_option_display_order_zero.sql`

The migration defines structure and access controls only. It does not insert CSV
rows, create application queries, or configure customer, cart, checkout, order,
delivery, payment, or admin-authentication features.

## Source package

The schema is based on every file in `data/import/v1`:

| File | Parsed rows | Database destination |
| --- | ---: | --- |
| `00_import_manifest.csv` | 9 | Import control file; not stored as catalogue data |
| `01_categories.csv` | 56 | `categories` |
| `02_products.csv` | 199 | `products`, with normalized price columns mapped through `product_prices` |
| `03_product_category_map.csv` | 580 | `product_categories` |
| `04_product_options.csv` | 361 | `product_options` |
| `05_product_prices.csv` | 401 | `product_prices` |
| `06_bed_addons.csv` | 183 | `bed_addons` |
| `07_material_adjustments.csv` | 284 | `material_price_adjustments` |
| `08_wardrobe_addons.csv` | 52 | `wardrobe_addons` |
| `09_fixed_components.csv` | 38 | `fixed_components` |

The README's package counts agree with parsed CSV records. The CSVs contain
quoted multiline fields, so physical line counts are not record counts.

`data/config/product-business-rules.csv` is a separate, authoritative business-
rules source derived from the reviewed catalogue and owner-supplied rules. It
contains exactly one availability and COD classification for every one of the
199 product codes. It does not modify or replace the import package.

Two further reviewed configuration sources are applied during local import
preparation without changing any file in `data/import/v1`:

- `data/config/material-colour-values.csv` records 26 authoritative colour
  values across Crush Velvet, Plush Velvet, Linen Fabric (also used by the
  source alias `Linen`), and Suede. Each palette cites BF-P021, BF-P022,
  BF-P023, or BF-P024 in `02_products.csv`, whose explicit colour list is the
  authority.
- `data/config/catalogue-option-corrections.csv` records three active,
  auditable exclusions. BF-OG0275, BF-OG0277, and BF-OG0279 incorrectly model
  Alina products as having a `Matching Bedroom Furniture` add-on. The
  authoritative Alina model has six separate products and five colour variants,
  not that inferred add-on.

The immutable source therefore remains at 361 option groups, while the
corrected production preparation contains 358 `product_options` rows.

## Shared design rules

- Every table has an internal UUID primary key. Import codes such as `BF-P001`
  remain immutable-looking, unique business identifiers rather than database
  primary keys.
- All catalogue tables have `created_at` and `updated_at` columns using
  `timestamptz`. Update triggers maintain `updated_at`.
- Foreign keys use internal UUIDs. An importer resolves CSV business codes to
  UUIDs before inserting dependent records.
- Product variants, option groups, and add-ons remain subordinate to a single
  canonical product. No option combination has a slug or URL column.
- Product URLs remain `/products/{slug}/`. Product slugs and canonical paths are
  independently unique and constrained to agree.
- Category slugs and full URL paths are unique. `categories.parent_id` stores
  the hierarchy independently from the SEO path.

## Tables

### `categories`

Stores category, landing-page, hierarchy, SEO, robots, sitemap, copy, and
implementation fields from `01_categories.csv`.

- Primary key: `id`.
- Business key: unique `category_code`, mapped from `Category ID`.
- Self-reference: nullable `parent_id` references `categories.id` and maps from
  `Parent Category ID`.
- SEO routing: unique `slug` and `url_path`, mapped from `Slug` and `URL`.
- Visibility fields: `route_status`, `launch_indexable`,
  `include_in_sitemap`, and `robots_directive` preserve the launch/future-page
  rules in the CSV.
- The remaining CSV content and SEO columns map directly to clearly named text
  or integer columns. Authored title/meta lengths and product count are kept as
  supplied rather than recalculated by the database.

### `products`

Stores one canonical catalogue record per row in `02_products.csv`.

- Primary key: `id`.
- Business key: unique `product_code`, mapped from `Product ID`.
- `primary_category_id` references `categories.id` and maps from
  `Primary Category ID`.
- Unique `slug` and `canonical_path` preserve the canonical product URL.
- Catalogue content, SEO content, source notes, technical notes, pricing basis,
  QA state, and import-ready state map from the equivalent CSV fields.
- `from_price_pence` maps from `From Price (£)` after conversion to pence.
- The wide price columns (`Base Price (£)`, size prices, and set-size prices)
  are not duplicated as columns. Their normalized equivalents come from
  `05_product_prices.csv` and are stored in `product_prices`.
- `availability` is non-null, supports `available` and `out_of_stock` only, and
  defaults to `available` because every product is available unless the owner
  manually marks it out of stock.
- `cod_eligible` is a required product-level boolean. It has no database default,
  so an importer must supply the reviewed classification instead of silently
  guessing.
- `data/config/product-business-rules.csv` maps both values to each product by
  stable `Product ID`.

### `product_categories`

Implements the many-to-many product/category relationship from
`03_product_category_map.csv`.

- Primary key: `id`.
- Business key: unique `relation_code`, mapped from `Relation ID`.
- `product_id` references `products.id`.
- `category_id` references `categories.id`.
- The unique constraint is `(product_id, category_id, relation_role)`, not only
  `(product_id, category_id)`. This preserves five source pairs that legitimately
  occur twice with different roles (`TYPE_COLLECTION` and `PRIMARY_CATEGORY`).
- `show_in_listing` and `launch_active` map the two CSV YES/NO fields.
- CSV `Section`, `Category Label`, and `Category URL` are validation snapshots;
  they are not stored because the referenced category is authoritative.

### `product_options`

Stores the product option-group rows from `04_product_options.csv`.

- Primary key: `id`.
- Business key: unique `option_group_code`, mapped from `Option Group ID`.
- `product_id` references the one canonical `products` row.
- `product_model`, `option_kind`, `group_name`, `display_order`, raw
  configuration, and implementation rule map directly.
- A `NONE` row represents a product with no selectable option group, so its
  source `display_order` is `0`. Selectable `VARIANT` and `ADDON` groups must
  retain a positive display order. The follow-up migration enforces these two
  cases explicitly and continues to reject every negative display order.
- `group_name` must be null for `NONE` rows and present for `VARIANT` or `ADDON`
  rows.
- `creates_separate_url` is constrained to false, matching all 361 source rows
  and the canonical-URL requirement.
- Product name, category, and subcategory CSV columns are validation snapshots
  and are derived from the referenced product instead of duplicated.

`raw_configuration_source` is retained for source traceability and later import
normalization. It is not intended to be parsed by the production storefront.
The three excluded Alina rows remain in `04_product_options.csv` for audit
history but are absent from the prepared `product_options` artifact.

### `product_option_values`

Stores normalized, customer-selectable values beneath an existing option group.
The migration intentionally creates no rows.

- Primary key: stable UUID `id`.
- `option_group_id` references `product_options.id` with cascade deletion.
- `value_key` is a stable, machine-readable key unique within its option group.
- `label` is the customer-facing value.
- `display_order` is positive and unique within an option group.
- `is_active` allows a value to be withdrawn without deleting historical
  catalogue structure.
- An active-value partial index supports ordered storefront reads.

The local preparation pipeline creates values only when they can be derived
deterministically from the option configuration and authoritative price/add-on
files. It does not infer values from ambiguous prose.

For each `Material-linked Colour` group, preparation joins the product's
authoritative `Material` option to `material-colour-values.csv`. The output uses
the selected Material option's normalized key as a prefix—for example,
`plush_velvet_black`—and retains `Black` as the customer-facing label. This
keeps same-named colours distinct across materials and lets the storefront map
a selected material to only its valid colours without parsing
`raw_configuration_source`. Palette order and active state come directly from
the reviewed config. All 23 affected option groups are resolved this way.

### `product_prices`

Stores normalized product prices from `05_product_prices.csv`.

- Primary key: `id`.
- Business key: unique `price_code`, mapped from `Price ID`.
- `product_id` references `products.id`.
- `(product_id, price_key)` is unique.
- `price_key` retains the normalized source keys: `base`, `single`,
  `small_double`, `double`, `king_size`, `2_seater`, `4_seater`, and
  `6_seater`.
- `price_pence` and `from_price_pence` are non-negative integers.
- `currency_code` is fixed to `GBP`.
- Product name and category CSV values are validation snapshots and are not
  duplicated.

### `bed_addons`

Stores add-on pricing rows from `06_bed_addons.csv`.

- Primary key: `id`.
- Business key: unique `addon_price_code`, mapped from `Add-on Price ID`.
- Nullable `target_product_id` references the canonical product receiving a
  product-specific add-on.
- Nullable `linked_product_id` references a separately catalogued product used
  as an add-on, such as a mattress.
- Group, option name/detail, size, price, and notes map directly.
- `price_pence` is non-negative and the currency is fixed to GBP.

The nullable product references are required by the source: 103 rows have no
target product; 28 of those identify a linked mattress product and 75 generic
divan storage/headboard rows identify neither product. These generic records
remain shared grouped pricing definitions. Their product eligibility will later
be resolved deterministically from the product option model and reviewed
business rules during import/application work. Target product IDs are not
invented, and the storefront must not hard-code the missing mapping.

### `material_price_adjustments`

Stores `07_material_adjustments.csv`.

- Primary key: `id`.
- Business key: unique `adjustment_code`, mapped from
  `Material Adjustment ID`.
- `product_id` references `products.id`.
- `(product_id, material, size)` is unique.
- The signed concept is represented by `adjustment_pence`; current source
  values are all non-negative, so the first migration enforces non-negative
  adjustments.
- Product name is a validation snapshot and is not duplicated.

### `wardrobe_addons`

Stores complete-set companion furniture from `08_wardrobe_addons.csv`.

- Primary key: `id`.
- Business key: unique `wardrobe_addon_code`, mapped from
  `Wardrobe Add-on ID`.
- `complete_set_product_id` and `addon_product_id` both reference canonical
  products and must differ.
- Each complete-set/add-on product pair is unique.
- Collection, item label, price, quantity rule, and finish rule map directly.
- Complete-set product name is a validation snapshot and is not duplicated.

### `fixed_components`

Stores included or fixed product characteristics from
`09_fixed_components.csv`.

- Primary key: `id`.
- Business key: unique `fixed_component_code`, mapped from
  `Fixed Component ID`.
- `product_id` references `products.id`.
- Each `(product_id, component)` pair is unique.
- Product name and category are validation snapshots and are not duplicated.

## Pricing representation

All stored monetary values are integer pence with `GBP` fixed by a check
constraint. Importers must parse the GBP decimal text and multiply it by 100
without using floating-point arithmetic. For example, `130` becomes `13000`.

The source audit found no malformed monetary values and no fractions smaller
than one penny. Product `From Price (£)` equals the minimum normalized product
price for all 199 products, and all wide product price cells agree with the 401
normalized price rows.

`products.from_price_pence` is retained as the catalogue/listing value, while
`product_prices` remains the authoritative price matrix. Add-on and adjustment
tables store their own pence values because they describe increments or linked
choices rather than canonical base prices.

BF-P041 is a documented source-precedence case. Its raw option prose lists
Single, Small Double, and Double, but both the structured King Size column in
`02_products.csv` and the normalized `BF-PR0164` row in
`05_product_prices.csv` independently specify King Size at GBP 230. Because the
two structured price sources agree, the prepared Size values include King Size;
the prose omission remains reported as a source warning.

## Options and add-ons

`product_options` defines what a canonical product can vary or add.
`product_option_values` is the runtime source for ordered customer-selectable
values. The storefront must not parse `raw_configuration_source`; that field is
an import trace only. Price and rule tables supply applicable amounts:

- Standard and product-specific bed choices: `bed_addons`.
- Size-dependent material increments: `material_price_adjustments`.
- Complete-set wardrobe companions: `wardrobe_addons`.
- Included/non-selectable characteristics: `fixed_components`.

None of these tables has an SEO slug or canonical URL. The selected combination
must remain UI state on the parent product page.

The authoritative `Divan Headboard` pricing rows contain exactly 17 distinct
design/type combinations and four size prices for each combination (68 rows).
Every design except Lopez Wing has Wooden Strut and Free Standing prices. Lopez
Wing has Free Standing prices only; preparation does not create a Wooden Strut
combination.

## Availability and COD

The availability field is intentionally status-based rather than quantity-
based. It is non-null, defaults to `available`, and its only values are
`available` and `out_of_stock`. There is no stock count, reservation, or
inventory-ledger column. Out-of-stock products remain publicly readable and
indexable; a later application layer will disable purchasing.

COD eligibility is the non-null `products.cod_eligible` boolean. It deliberately
has no default. `data/config/product-business-rules.csv` supplies the reviewed
value for all 199 product codes: 136 are COD eligible and 63 are Advance Payment
Only. The business-rules CSV also records the rule applied to each product for
auditability.

## Public access and Row Level Security

RLS is enabled on all ten catalogue tables. Each table has one SELECT policy
for the `anon` and `authenticated` roles. Those roles receive SELECT only;
INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, and TRIGGER privileges are
revoked, and there are no write policies.

The category policy exposes only rows where `route_status = 'ACTIVE'` and
`launch_indexable` is true. FUTURE rows remain available to trusted management
processes but do not appear as public launch categories. The product/category
policy exposes only `launch_active` relationships, and the option-value policy
exposes only active values. Product reads are not filtered by availability, so
out-of-stock products remain public and SEO-accessible.

Future trusted catalogue import or admin processes must use a server-side
privileged connection. No service-role or secret credential belongs in browser
or shared application code.

## Recommended import order

1. Validate all source IDs and convert YES/NO values and GBP amounts.
2. Import root `categories` rows, followed by child categories after resolving
   `Parent Category ID` to `parent_id`.
3. Validate `data/config/product-business-rules.csv` against all 199 product
   codes, then import `products` after resolving `Primary Category ID`. Supply
   its required `cod_eligible` value and reviewed availability.
4. Import `product_options`.
5. Normalize and import `product_option_values` only from deterministic source
   values; do not parse configuration prose in storefront code.
6. Import `product_prices`.
7. Import `bed_addons` after resolving any provided target and linked product
   IDs. Obtain the missing generic add-on eligibility mapping before attaching
   those definitions to products.
8. Import `material_price_adjustments`.
9. Import `wardrobe_addons`.
10. Import `fixed_components`.
11. Import `product_categories` last, matching the package README.

The import should run transactionally and fail on unresolved nonblank business
codes rather than silently creating or guessing related rows.

## Initial production import

The deterministic generator is
`scripts/catalogue-import/generate-initial-sql.mjs`. It reads only the reviewed
JSON artifacts in `data/generated/catalogue-import-v1` and their validation
report. Run `npm run catalogue:generate-sql` to create:

- `supabase/imports/202610110001_initial_catalogue_import.sql`
- `supabase/imports/202610110001_verify_initial_catalogue.sql`

Run `npm run catalogue:validate-sql` to prove that both checked-in SQL files are
byte-for-byte equal to fresh deterministic output, that each expected prepared
row is represented exactly once, and that the artifact counts, stable keys,
foreign references, monetary values, and reviewed special cases still satisfy
the production contract. The generator reads no environment variables and has
no network or database client.

### Import order and expected rows

The production insert order follows the applied foreign keys:

1. `categories` — 56
2. `products` — 199
3. `product_options` — 358
4. `product_option_values` — 1,804
5. `product_prices` — 401
6. `bed_addons` — 183
7. `material_price_adjustments` — 284
8. `wardrobe_addons` — 52
9. `fixed_components` — 38
10. `product_categories` — 580

The import opens one transaction, loads the prepared rows into transaction-local
temporary tables, performs a target-state preflight, inserts into the production
tables, runs database-side assertions, and commits only if every check passes.
The temporary tables are dropped automatically at commit or rollback.

### Safe reruns

This file is an initial import, not a future catalogue synchronizer. Its
preflight accepts exactly two target states:

- every catalogue table is empty, for the first import; or
- all ten tables have the expected counts and every prepared UUID still maps to
  the same stable business identity, for a safe rerun.

Production inserts use `ON CONFLICT (id) DO NOTHING`. They never update an
existing row, so a rerun does not silently reset owner-controlled fields or
manual edits. A partially populated catalogue, added/removed rows, or a stable
identity mismatch raises an exception. Initial-state assertions also require
all 199 products to remain available and the original public/FUTURE state; if a
later owner change makes those initial assertions false, the rerun fails and
rolls back instead of overwriting the change.

### Verification and recovery

After a successful import, run
`supabase/imports/202610110001_verify_initial_catalogue.sql`. It starts a
read-only transaction and returns separate result sets for table counts,
products by major category, COD and availability, category launch state,
option-group/value totals, orphan checks, the three Alina exclusions, BF-P041
King Size, and the Lopez Wing headboard rule. Every `passed` value should be
true, and every orphan or invalid-combination count should be zero.

If any insert, constraint, preflight, or post-import assertion fails, PostgreSQL
aborts the transaction and `COMMIT` cannot leave a partial catalogue. Record the
first error, issue `ROLLBACK` if the SQL client leaves the failed transaction
open, correct the prepared artifact or target-state mismatch, regenerate and
validate the SQL locally, then rerun the complete initial import. Do not delete
or truncate catalogue tables as a recovery shortcut.

## Source observations and deferred mappings

- Product names are not identifiers: 199 product rows contain 155 distinct
  names. Product codes are the stable lookup key.
- Five product/category pairs occur twice because each has two different
  relation roles. The schema preserves both records.
- Availability and product-level COD eligibility are absent from
  `data/import/v1`; the reviewed values are supplied separately by
  `data/config/product-business-rules.csv`. All 199 rules are unambiguous.
- The source calls the four qualifying products `Leather Beds`; all four names
  explicitly begin with `Faux Leather`, so they unambiguously implement the
  owner-defined Faux Leather Beds COD rule.
- Bed add-on applicability is incomplete for generic pricing rows: 103 rows
  omit a target product, including 75 rows with neither a target nor linked
  product. No product mapping is inferred.
- Category `Product Count` is authored catalogue metadata, not a cross-table
  constraint. `BF-C017` declares 38 visible wardrobe products while 69 products
  have some relationship to it; future categories `BF-C041` through `BF-C044`
  each declare two products while their launch relationships are inactive.
- All nonblank foreign business IDs in the package resolve successfully. There
  are no category-parent cycles, duplicate product slugs, duplicate category
  slugs/paths, malformed prices, or SEO title/meta length mismatches.
