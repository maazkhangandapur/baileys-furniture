-- Baileys Furniture initial catalogue verification (READ ONLY)
-- This script contains SELECT statements only inside a read-only transaction.

BEGIN TRANSACTION READ ONLY;

-- 1. Counts per production table.
SELECT
  table_name,
  expected_count,
  actual_count,
  actual_count = expected_count AS passed
FROM (VALUES
    (E'categories', 56::bigint, (SELECT count(*) FROM public.categories)),
    (E'products', 199::bigint, (SELECT count(*) FROM public.products)),
    (E'product_options', 358::bigint, (SELECT count(*) FROM public.product_options)),
    (E'product_option_values', 1804::bigint, (SELECT count(*) FROM public.product_option_values)),
    (E'product_prices', 401::bigint, (SELECT count(*) FROM public.product_prices)),
    (E'bed_addons', 183::bigint, (SELECT count(*) FROM public.bed_addons)),
    (E'material_price_adjustments', 284::bigint, (SELECT count(*) FROM public.material_price_adjustments)),
    (E'wardrobe_addons', 52::bigint, (SELECT count(*) FROM public.wardrobe_addons)),
    (E'fixed_components', 38::bigint, (SELECT count(*) FROM public.fixed_components)),
    (E'product_categories', 580::bigint, (SELECT count(*) FROM public.product_categories))
) AS counts(table_name, expected_count, actual_count)
ORDER BY table_name;

-- 2. Product count by major category/section.
SELECT section AS major_category, count(*) AS product_count
FROM public.products
GROUP BY section
ORDER BY section;

-- 3. COD eligibility counts.
SELECT
  CASE WHEN cod_eligible THEN E'COD eligible' ELSE E'Advance Payment Only' END AS cod_status,
  count(*) AS product_count
FROM public.products
GROUP BY cod_eligible
ORDER BY cod_eligible DESC;

-- 4. Availability counts (null is surfaced explicitly if schema state is invalid).
SELECT coalesce(availability, E'<NULL>') AS availability, count(*) AS product_count
FROM public.products
GROUP BY availability
ORDER BY availability NULLS FIRST;

-- 5. Public launch and FUTURE category counts.
SELECT
  CASE
    WHEN route_status = E'ACTIVE' AND launch_indexable IS TRUE THEN E'ACTIVE public launch'
    WHEN route_status = E'FUTURE' THEN E'FUTURE'
    ELSE E'other/non-public'
  END AS category_state,
  count(*) AS category_count
FROM public.categories
GROUP BY 1
ORDER BY 1;

-- 6. Option-group/value counts by option kind.
SELECT
  option_group.option_kind,
  count(DISTINCT option_group.id) AS option_group_count,
  count(option_value.id) AS option_value_count
FROM public.product_options option_group
LEFT JOIN public.product_option_values option_value
  ON option_value.option_group_id = option_group.id
GROUP BY option_group.option_kind
ORDER BY option_group.option_kind;

-- 7. Orphan checks. Every orphan_count must be zero.
SELECT check_name, orphan_count, orphan_count = 0 AS passed
FROM (
  SELECT E'category parents' AS check_name, count(*) AS orphan_count
  FROM public.categories child LEFT JOIN public.categories parent ON parent.id = child.parent_id
  WHERE child.parent_id IS NOT NULL AND parent.id IS NULL
  UNION ALL
  SELECT E'product primary categories', count(*)
  FROM public.products child LEFT JOIN public.categories parent ON parent.id = child.primary_category_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'product-category products', count(*)
  FROM public.product_categories child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'product-category categories', count(*)
  FROM public.product_categories child LEFT JOIN public.categories parent ON parent.id = child.category_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'product-option products', count(*)
  FROM public.product_options child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'option-value groups', count(*)
  FROM public.product_option_values child LEFT JOIN public.product_options parent ON parent.id = child.option_group_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'product-price products', count(*)
  FROM public.product_prices child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'bed-add-on target products', count(*)
  FROM public.bed_addons child LEFT JOIN public.products parent ON parent.id = child.target_product_id
  WHERE child.target_product_id IS NOT NULL AND parent.id IS NULL
  UNION ALL
  SELECT E'bed-add-on linked products', count(*)
  FROM public.bed_addons child LEFT JOIN public.products parent ON parent.id = child.linked_product_id
  WHERE child.linked_product_id IS NOT NULL AND parent.id IS NULL
  UNION ALL
  SELECT E'material-adjustment products', count(*)
  FROM public.material_price_adjustments child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'wardrobe complete-set products', count(*)
  FROM public.wardrobe_addons child LEFT JOIN public.products parent ON parent.id = child.complete_set_product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'wardrobe add-on products', count(*)
  FROM public.wardrobe_addons child LEFT JOIN public.products parent ON parent.id = child.addon_product_id
  WHERE parent.id IS NULL
  UNION ALL
  SELECT E'fixed-component products', count(*)
  FROM public.fixed_components child LEFT JOIN public.products parent ON parent.id = child.product_id
  WHERE parent.id IS NULL
) AS orphan_checks
ORDER BY check_name;

-- 8. The three excluded Alina option groups must each be absent.
SELECT
  excluded.option_group_code,
  count(option_group.id) AS found_count,
  count(option_group.id) = 0 AS passed
FROM (VALUES (E'BF-OG0275'), (E'BF-OG0277'), (E'BF-OG0279')) AS excluded(option_group_code)
LEFT JOIN public.product_options option_group
  ON option_group.option_group_code = excluded.option_group_code
GROUP BY excluded.option_group_code
ORDER BY excluded.option_group_code;

-- 9. BF-P041 King Size must be an active prepared option backed by its normalized price.
SELECT
  product.product_code,
  option_group.option_group_code,
  option_value.value_key,
  option_value.label,
  option_value.is_active,
  price.price_code,
  price.price_pence,
  (
    option_value.value_key = E'king_size'
    AND option_value.label = E'King Size'
    AND option_value.is_active IS TRUE
    AND price.price_key = E'king_size'
    AND price.price_pence = 23000
  ) AS passed
FROM public.products product
JOIN public.product_options option_group
  ON option_group.product_id = product.id AND option_group.group_name = E'Size'
JOIN public.product_option_values option_value
  ON option_value.option_group_id = option_group.id AND option_value.value_key = E'king_size'
JOIN public.product_prices price
  ON price.product_id = product.id AND price.price_key = E'king_size'
WHERE product.product_code = E'BF-P041';

-- 10. Lopez Wing/Wings must have four Free Standing price rows and no Wooden Strut combination.
WITH invalid_combinations AS (
  SELECT addon.id
  FROM public.bed_addons addon
  WHERE lower(addon.option_name) IN (E'lopez wing', E'lopez wings')
    AND lower(coalesce(addon.option_detail, E'')) = E'wooden strut'
  UNION ALL
  SELECT value.id
  FROM public.product_option_values value
  JOIN public.product_options option_group ON option_group.id = value.option_group_id
  WHERE option_group.group_name = E'Headboard'
    AND (
      lower(value.value_key) IN (E'lopez_wing_wooden_strut', E'lopez_wings_wooden_strut')
      OR lower(value.label) LIKE E'lopez wing%wooden strut%'
      OR lower(value.label) LIKE E'lopez wings%wooden strut%'
    )
), free_standing_prices AS (
  SELECT addon.id
  FROM public.bed_addons addon
  WHERE lower(addon.option_name) IN (E'lopez wing', E'lopez wings')
    AND lower(coalesce(addon.option_detail, E'')) = E'free standing'
)
SELECT
  (SELECT count(*) FROM invalid_combinations) AS invalid_wooden_strut_count,
  (SELECT count(*) FROM free_standing_prices) AS free_standing_price_count,
  (
    (SELECT count(*) FROM invalid_combinations) = 0
    AND (SELECT count(*) FROM free_standing_prices) = 4
  ) AS passed;

COMMIT;
