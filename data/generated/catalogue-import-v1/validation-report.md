# Catalogue import v1 dry-run validation

Result: **passed with warnings**

This is a local preparation report. The script contains no Supabase client, reads no environment variables, and performs no network or database calls.

## Candidate prepared row counts

| Table | Rows |
| --- | ---: |
| `categories` | 56 |
| `products` | 199 |
| `product_categories` | 580 |
| `product_options` | 358 |
| `product_option_values` | 1804 |
| `product_prices` | 401 |
| `bed_addons` | 183 |
| `material_price_adjustments` | 284 |
| `wardrobe_addons` | 52 |
| `fixed_components` | 38 |

## Validation results

| Status | Check | Expected | Actual |
| --- | --- | --- | --- |
| PASS | categories source row count | 56 | 56 |
| PASS | products source row count | 199 | 199 |
| PASS | productCategories source row count | 580 | 580 |
| PASS | productOptions source row count | 361 | 361 |
| PASS | productPrices source row count | 401 | 401 |
| PASS | bedAddons source row count | 183 | 183 |
| PASS | materialAdjustments source row count | 284 | 284 |
| PASS | wardrobeAddons source row count | 52 | 52 |
| PASS | fixedComponents source row count | 38 | 38 |
| PASS | businessRules source row count | 199 | 199 |
| PASS | manifest file names and declared counts match the package contract | 0 | 0 |
| PASS | effective migration contract contains all required tables, core columns, and the conditional option display-order rule | 0 | 0 |
| PASS | authoritative material/colour config row count | 26 | 26 |
| PASS | explicit option correction row count | 3 | 3 |
| PASS | Alina inferred add-on exclusions match the supplied authoritative correction set | 0 | 0 |
| PASS | material/colour config matches authoritative Baileys product colour lists | 0 | 0 |
| PASS | unique product IDs | 199 | 199 |
| PASS | unique category IDs | 56 | 56 |
| PASS | business rules resolve every product exactly once with no extras | 199 | 199 |
| PASS | business-rule identity snapshots match products | 0 | 0 |
| PASS | category parent references resolve with no cycles | 0 | 0 |
| PASS | product primary category references and URL snapshots resolve | 0 | 0 |
| PASS | duplicate product slugs | 0 | 0 |
| PASS | duplicate canonical product paths | 0 | 0 |
| PASS | duplicate category paths | 0 | 0 |
| PASS | duplicate category slugs | 0 | 0 |
| PASS | products with non-null valid availability | 199 | 199 |
| PASS | products with non-null COD eligibility | 199 | 199 |
| PASS | COD eligible product count | 136 | 136 |
| PASS | Advance Payment Only product count | 63 | 63 |
| PASS | public launch category count | 52 | 52 |
| PASS | FUTURE category count | 4 | 4 |
| PASS | public launch product/category relationship count | 572 | 572 |
| PASS | launch-inactive product/category relationship count | 8 | 8 |
| PASS | NONE option groups accepted with display_order 0 | 61 | 61 |
| PASS | normalized prices match every populated wide product price and from price | 0 | 0 |
| PASS | BF-P041 King Size is authorized by matching wide and normalized structured pricing | true | true |
| PASS | each structured headboard design/type combination has all four size prices | 0 | 0 |
| PASS | all 17 headboard combinations match structured pricing and Lopez Wing is Free Standing only | true | true |
| PASS | original unresolved option group count before authoritative corrections | 26 | 26 |
| PASS | all material-linked colour groups use authoritative normalized palettes | 23 | 23 |
| PASS | every production option group is normalized, intentionally NONE, unresolved, or ambiguous | 358 | 358 |
| PASS | source option groups equal prepared, excluded, and unresolved groups | 361 | 361 |
| PASS | unresolved production option groups | 0 | 0 |
| PASS | ambiguous production option groups | 0 | 0 |
| PASS | duplicate option value keys within a group | 0 | 0 |
| PASS | duplicate option value display orders within a group | 0 | 0 |
| PASS | all monetary values convert to whole integer pence | 0 | 0 |
| PASS | negative monetary values | 0 | 0 |
| PASS | duplicate product/category/role relationships | 0 | 0 |
| PASS | duplicate named option groups within a product | 0 | 0 |
| PASS | duplicate normalized price keys within a product | 0 | 0 |
| PASS | duplicate product/material/size adjustments | 0 | 0 |
| PASS | duplicate complete-set/add-on product pairs | 0 | 0 |
| PASS | duplicate fixed components within a product | 0 | 0 |
| PASS | prepared rows satisfy migration CHECK constraints | 0 | 0 |
| PASS | categories prepared row count matches the corrected production contract | 56 | 56 |
| PASS | products prepared row count matches the corrected production contract | 199 | 199 |
| PASS | productCategories prepared row count matches the corrected production contract | 580 | 580 |
| PASS | productOptions prepared row count matches the corrected production contract | 358 | 358 |
| PASS | productPrices prepared row count matches the corrected production contract | 401 | 401 |
| PASS | bedAddons prepared row count matches the corrected production contract | 183 | 183 |
| PASS | materialPriceAdjustments prepared row count matches the corrected production contract | 284 | 284 |
| PASS | wardrobeAddons prepared row count matches the corrected production contract | 52 | 52 |
| PASS | fixedComponents prepared row count matches the corrected production contract | 38 | 38 |
| PASS | orphaned prepared category parent references | 0 | 0 |
| PASS | orphaned prepared product primary-category references | 0 | 0 |
| PASS | orphaned prepared relationship product references | 0 | 0 |
| PASS | orphaned prepared relationship category references | 0 | 0 |
| PASS | orphaned prepared option product references | 0 | 0 |
| PASS | orphaned prepared option-value group references | 0 | 0 |
| PASS | orphaned prepared price product references | 0 | 0 |
| PASS | orphaned prepared bed-add-on product references | 0 | 0 |
| PASS | orphaned prepared material-adjustment product references | 0 | 0 |
| PASS | orphaned prepared wardrobe-add-on product references | 0 | 0 |
| PASS | orphaned prepared fixed-component product references | 0 | 0 |
| PASS | shared generic bed add-on rows remain untargeted | 75 | 75 |
| PASS | prepared rows have unique deterministic UUID primary keys | 3955 | 3955 |

## Option-value normalization

- Original source option groups: 361
- Prepared production option groups: 358
- Original unresolved option groups: 26
- Normalized values: 1804
- Fully normalized option groups: 297
- Intentionally value-less `NONE` groups: 61
- Final unresolved option groups: 0
- Ambiguous option groups: 0
- Explicitly excluded source groups: 3

### Explicit exclusions

| Product ID | Option group ID | Action | Reason | Authority |
| --- | --- | --- | --- | --- |
| BF-P129 | BF-OG0275 | EXCLUDE_FROM_PRODUCTION_IMPORT | Inferred Matching Bedroom Furniture add-on has no authoritative option values | Authoritative Alina catalogue model supplied 2026-10-11: six separate products with colour variants only |
| BF-P130 | BF-OG0277 | EXCLUDE_FROM_PRODUCTION_IMPORT | Inferred Matching Bedroom Furniture add-on has no authoritative option values | Authoritative Alina catalogue model supplied 2026-10-11: six separate products with colour variants only |
| BF-P131 | BF-OG0279 | EXCLUDE_FROM_PRODUCTION_IMPORT | Inferred Matching Bedroom Furniture add-on has no authoritative option values | Authoritative Alina catalogue model supplied 2026-10-11: six separate products with colour variants only |

## Source observations

- BF-OG0114 / BF-P041 Size lists Single, Small Double, Double in Raw Configuration Source but normalized prices list Single, Small Double, Double, King Size; values follow authoritative 05_product_prices.csv.

## Structural mismatches

None.

## Errors

None.

## Safety confirmation

- Supabase credentials required: no
- Supabase packages imported: no
- Remote calls performed: no
- Database writes performed: no
- Source CSV writes performed: no

