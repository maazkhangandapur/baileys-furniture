# Catalogue import v1 dry-run validation

Result: **passed with warnings**

This is a local preparation report. The script contains no Supabase client, reads no environment variables, and performs no network or database calls.

## Candidate prepared row counts

| Table | Rows |
| --- | ---: |
| `categories` | 56 |
| `products` | 199 |
| `product_categories` | 580 |
| `product_options` | 361 |
| `product_option_values` | 1269 |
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
| PASS | each structured headboard design/type combination has all four size prices | 0 | 0 |
| PASS | every option group is normalized, intentionally NONE, or explicitly unresolved | 361 | 361 |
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
| PASS | categories prepared row count matches source | 56 | 56 |
| PASS | products prepared row count matches source | 199 | 199 |
| PASS | productCategories prepared row count matches source | 580 | 580 |
| PASS | productOptions prepared row count matches source | 361 | 361 |
| PASS | productPrices prepared row count matches source | 401 | 401 |
| PASS | bedAddons prepared row count matches source | 183 | 183 |
| PASS | materialPriceAdjustments prepared row count matches source | 284 | 284 |
| PASS | wardrobeAddons prepared row count matches source | 52 | 52 |
| PASS | fixedComponents prepared row count matches source | 38 | 38 |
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
| PASS | prepared rows have unique deterministic UUID primary keys | 3423 | 3423 |

## Option-value normalization

- Normalized values: 1269
- Fully normalized option groups: 274
- Intentionally value-less `NONE` groups: 61
- Unresolved option groups: 26

| Product ID | Option group ID | Group | Reason |
| --- | --- | --- | --- |
| BF-P028 | BF-OG0061 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P029 | BF-OG0066 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P030 | BF-OG0071 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P031 | BF-OG0076 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P032 | BF-OG0081 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P033 | BF-OG0086 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P034 | BF-OG0091 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P035 | BF-OG0096 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P036 | BF-OG0101 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P058 | BF-OG0149 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P059 | BF-OG0154 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P060 | BF-OG0159 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P061 | BF-OG0164 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P062 | BF-OG0169 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P063 | BF-OG0174 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P064 | BF-OG0179 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P065 | BF-OG0184 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P066 | BF-OG0189 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P067 | BF-OG0194 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P068 | BF-OG0199 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P069 | BF-OG0204 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P070 | BF-OG0209 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P071 | BF-OG0214 | Material-linked Colour | The source says only ‘Material-linked colours’; no authoritative colour values are supplied. |
| BF-P129 | BF-OG0275 | Matching Bedroom Furniture | No wardrobe add-on rows target this product and Raw Configuration Source contains no add-on values. |
| BF-P130 | BF-OG0277 | Matching Bedroom Furniture | No wardrobe add-on rows target this product and Raw Configuration Source contains no add-on values. |
| BF-P131 | BF-OG0279 | Matching Bedroom Furniture | No wardrobe add-on rows target this product and Raw Configuration Source contains no add-on values. |

## Source observations

- BF-OG0114 / BF-P041 Size lists Single, Small Double, Double in Raw Configuration Source but normalized prices list Single, Small Double, Double, King Size; values follow authoritative 05_product_prices.csv.
- Twenty-three Material-linked Colour option groups provide no colour values; they remain unresolved and receive no product_option_values rows.
- Three Alina Matching Bedroom Furniture groups (BF-OG0275, BF-OG0277, BF-OG0279) have no structured wardrobe add-on rows and their raw configuration contains only colours; they remain unresolved.
- The raw headboard configuration lists two types and nine designs without an explicit compatibility matrix. The authoritative bed-add-on rows provide 17 priced combinations: Lopez Wing exists only as Free Standing. Normalization follows those structured combinations and does not fabricate Wooden Strut + Lopez Wing.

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

