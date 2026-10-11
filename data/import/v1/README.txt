BAILEYS FURNITURE — FINAL IMPORT CSV PACKAGE v1

SOURCE OF TRUTH
- Baileys_Furniture_Website_Import_Architecture_v1.xlsx
- Built from the 199-product Master SEO/Import Catalogue and Master Category SEO workbook.

PACKAGE COUNTS
- Products: 199
- Category/Landing Pages: 56
- Product-Category Relations: 580
- Product Option Group Rows: 361
- Normalized Product Price Rows: 401
- Bed Add-on Price Rows: 183
- Material Adjustment Rows: 284
- Wardrobe Add-on Rows: 52
- Fixed/Included Component Rows: 38

RECOMMENDED IMPORT ORDER
1. 01_categories.csv
2. 02_products.csv
3. 04_product_options.csv
4. 05_product_prices.csv
5. 06_bed_addons.csv
6. 07_material_adjustments.csv
7. 08_wardrobe_addons.csv
8. 09_fixed_components.csv
9. 03_product_category_map.csv

IMPORTANT IMPLEMENTATION RULES
- Canonical product URL pattern: /products/{slug}/
- Do not create separate indexable URLs for product variants/add-on combinations.
- Only category rows marked Launch Indexable = YES belong in the launch XML sitemap.
- Four prepared Sofa Bed subtype pages remain future/filter-only at launch.
- Wardrobe companion furniture can belong to collection pages while remaining hidden from the main /wardrobes/ grid.
- Never invent missing supplier specifications.
- Images/media are intentionally not included yet; attach them later by stable Product ID.
