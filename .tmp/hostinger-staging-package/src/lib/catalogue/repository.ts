import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { createCatalogueClient } from "@/lib/supabase/catalogue";
import {
  isProductOptionValueAllowed,
  isProductPriceKeyAllowed,
  isSharedBedAddonApplicableToProduct,
} from "@/lib/pricing/shared-addon-applicability";
import type {
  BedAddonRow,
  CategoryRow,
  FixedComponentRow,
  MaterialPriceAdjustmentRow,
  ProductCategoryRow,
  ProductOptionRow,
  ProductOptionValueRow,
  ProductPriceRow,
  ProductRow,
  WardrobeAddonRow,
} from "@/types/database";
import {
  CATALOGUE_CACHE_TAG,
  CATEGORY_ROUTES_CACHE_TAG,
  PRODUCT_ROUTES_CACHE_TAG,
  categoryCacheTag,
  productCacheTag,
} from "./cache";
import { CatalogueRepositoryError } from "./errors";
import type {
  CategoryProductListItem,
  ProductDetail,
  ProductOptionWithValues,
  PublicCategoryRoute,
  PublicProductRoute,
} from "./types";

const CATEGORY_COLUMNS =
  "id,category_code,parent_id,section,page_level,label,slug,url_path,route_status,launch_indexable,include_in_sitemap,robots_directive,product_count,primary_keyword,secondary_keywords,search_intent,seo_title,seo_title_length,meta_description,meta_description_length,h1,intro_copy,below_grid_copy,content_sections,internal_links,faq,breadcrumb,schema_recommendation,canonical_indexation_rule,implementation_notes,content_status,created_at,updated_at" as const;

const PRODUCT_COLUMNS =
  "id,product_code,section,subcategory_collection,name,slug,canonical_path,primary_category_id,h1,primary_keyword,secondary_keywords,seo_title,seo_title_length,meta_description,meta_description_length,short_description,full_description,key_features,confirmed_specs,raw_variants_addons,internal_link_targets,faq_prompts,technical_notes,source_url_1,source_url_2,seo_status,content_risk,pricing_basis,from_price_pence,pricing_notes,pricing_source_product_name,seo_qa_status,import_ready,availability,cod_eligible,created_at,updated_at" as const;

const PRODUCT_CATEGORY_COLUMNS =
  "id,relation_code,product_id,category_id,relation_role,show_in_listing,launch_active,notes,created_at,updated_at" as const;

const PRODUCT_OPTION_COLUMNS =
  "id,option_group_code,product_id,product_model,option_kind,group_name,display_order,creates_separate_url,raw_configuration_source,implementation_rule,created_at,updated_at" as const;

const PRODUCT_OPTION_VALUE_COLUMNS =
  "id,option_group_id,value_key,label,display_order,is_active,created_at,updated_at" as const;

const PRODUCT_PRICE_COLUMNS =
  "id,price_code,product_id,pricing_basis,price_key,price_label,price_pence,from_price_pence,currency_code,created_at,updated_at" as const;

const MATERIAL_ADJUSTMENT_COLUMNS =
  "id,adjustment_code,product_id,material,size,adjustment_pence,currency_code,notes,created_at,updated_at" as const;

const BED_ADDON_COLUMNS =
  "id,addon_price_code,addon_group,target_product_id,linked_product_id,option_name,option_detail,size,price_pence,currency_code,notes,created_at,updated_at" as const;

const WARDROBE_ADDON_COLUMNS =
  "id,wardrobe_addon_code,collection,complete_set_product_id,addon_product_id,addon_item,addon_price_pence,currency_code,quantity_rule,finish_rule,created_at,updated_at" as const;

const FIXED_COMPONENT_COLUMNS =
  "id,fixed_component_code,product_id,component,created_at,updated_at" as const;

const CATEGORY_PATH_PATTERN = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)+$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PRODUCT_CODE_PATTERN = /^BF-P[0-9]{3}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function databaseFailure(operation: string): never {
  throw new CatalogueRepositoryError(operation);
}

async function safelyRead<T>(
  operation: string,
  read: () => Promise<T>,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof CatalogueRepositoryError) throw error;
    return databaseFailure(operation);
  }
}

function isValidCategoryPath(path: string): boolean {
  return CATEGORY_PATH_PATTERN.test(path);
}

function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

function isValidProductCode(productCode: string): boolean {
  return PRODUCT_CODE_PATTERN.test(productCode);
}

function isValidUuid(id: string): boolean {
  return UUID_PATTERN.test(id);
}

async function queryPublicCategories(): Promise<CategoryRow[]> {
  const { data, error } = await createCatalogueClient()
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("route_status", "ACTIVE")
    .eq("launch_indexable", true)
    .order("url_path", { ascending: true });

  if (error) databaseFailure("list public categories");
  return data ?? [];
}

async function queryPublicCategoryByPath(
  urlPath: string,
): Promise<CategoryRow | null> {
  if (!isValidCategoryPath(urlPath)) return null;

  const { data, error } = await createCatalogueClient()
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("url_path", urlPath)
    .eq("route_status", "ACTIVE")
    .eq("launch_indexable", true)
    .maybeSingle();

  if (error) databaseFailure("find public category by path");
  return data;
}

async function queryPublicCategoryProducts(
  categoryId: string,
): Promise<CategoryProductListItem[]> {
  if (!isValidUuid(categoryId)) return [];

  const client = createCatalogueClient();
  const { data: relationships, error: relationshipError } = await client
    .from("product_categories")
    .select(PRODUCT_CATEGORY_COLUMNS)
    .eq("category_id", categoryId)
    .eq("launch_active", true)
    .eq("show_in_listing", true)
    .order("relation_code", { ascending: true });

  if (relationshipError) databaseFailure("list public category relationships");
  if (!relationships?.length) return [];

  const productIds = relationships.map((relationship) => relationship.product_id);
  const { data: products, error: productError } = await client
    .from("products")
    .select(PRODUCT_COLUMNS)
    .in("id", productIds);

  if (productError) databaseFailure("list public category products");

  const productsById = new Map(
    (products ?? []).map((product) => [product.id, product]),
  );

  return relationships.flatMap((relation) => {
    const product = productsById.get(relation.product_id);
    return product ? [{ relation, product }] : [];
  });
}

async function queryProductBySlug(slug: string): Promise<ProductRow | null> {
  if (!isValidSlug(slug)) return null;

  const { data, error } = await createCatalogueClient()
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  if (error) databaseFailure("find product by slug");
  return data;
}

async function queryProductByCode(
  productCode: string,
): Promise<ProductRow | null> {
  if (!isValidProductCode(productCode)) return null;

  const { data, error } = await createCatalogueClient()
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("product_code", productCode)
    .maybeSingle();

  if (error) databaseFailure("find product by code");
  return data;
}

async function queryProductOptions(
  productId: string,
): Promise<ProductOptionWithValues[]> {
  if (!isValidUuid(productId)) return [];

  const client = createCatalogueClient();
  const { data: groups, error: groupError } = await client
    .from("product_options")
    .select(PRODUCT_OPTION_COLUMNS)
    .eq("product_id", productId)
    .order("display_order", { ascending: true });

  if (groupError) databaseFailure("list product option groups");
  if (!groups?.length) return [];

  const groupIds = groups.map((group) => group.id);
  const { data: values, error: valueError } = await client
    .from("product_option_values")
    .select(PRODUCT_OPTION_VALUE_COLUMNS)
    .in("option_group_id", groupIds)
    .eq("is_active", true)
    .order("display_order", { ascending: true });

  if (valueError) databaseFailure("list active product option values");

  const valuesByGroup = new Map<string, ProductOptionValueRow[]>();
  for (const value of values ?? []) {
    const groupValues = valuesByGroup.get(value.option_group_id) ?? [];
    groupValues.push(value);
    valuesByGroup.set(value.option_group_id, groupValues);
  }

  return groups.map((group) => ({
    ...group,
    values: valuesByGroup.get(group.id) ?? [],
  }));
}

async function queryProductPrices(productId: string): Promise<ProductPriceRow[]> {
  if (!isValidUuid(productId)) return [];

  const { data, error } = await createCatalogueClient()
    .from("product_prices")
    .select(PRODUCT_PRICE_COLUMNS)
    .eq("product_id", productId)
    .order("price_pence", { ascending: true })
    .order("price_key", { ascending: true });

  if (error) databaseFailure("list product prices");
  return data ?? [];
}

async function queryMaterialPriceAdjustments(
  productId: string,
): Promise<MaterialPriceAdjustmentRow[]> {
  if (!isValidUuid(productId)) return [];

  const { data, error } = await createCatalogueClient()
    .from("material_price_adjustments")
    .select(MATERIAL_ADJUSTMENT_COLUMNS)
    .eq("product_id", productId)
    .order("material", { ascending: true })
    .order("size", { ascending: true });

  if (error) databaseFailure("list material price adjustments");
  return data ?? [];
}

async function queryApplicableBedAddons(
  productId: string,
  productCode?: string,
): Promise<BedAddonRow[]> {
  if (!isValidUuid(productId)) return [];

  let query = createCatalogueClient()
    .from("bed_addons")
    .select(BED_ADDON_COLUMNS);

  query = productCode
    ? query.or(`target_product_id.eq.${productId},target_product_id.is.null`)
    : query.eq("target_product_id", productId);

  const { data, error } = await query
    .order("addon_group", { ascending: true })
    .order("size", { ascending: true })
    .order("option_name", { ascending: true });

  if (error) databaseFailure("list applicable bed add-ons");
  return (data ?? []).filter(
    (addon) =>
      addon.target_product_id === productId ||
      (productCode !== undefined &&
        isSharedBedAddonApplicableToProduct(productCode, addon)),
  );
}

async function queryWardrobeAddons(
  productId: string,
): Promise<WardrobeAddonRow[]> {
  if (!isValidUuid(productId)) return [];

  const { data, error } = await createCatalogueClient()
    .from("wardrobe_addons")
    .select(WARDROBE_ADDON_COLUMNS)
    .eq("complete_set_product_id", productId)
    .order("wardrobe_addon_code", { ascending: true });

  if (error) databaseFailure("list wardrobe add-ons");
  return data ?? [];
}

async function queryFixedComponents(
  productId: string,
): Promise<FixedComponentRow[]> {
  if (!isValidUuid(productId)) return [];

  const { data, error } = await createCatalogueClient()
    .from("fixed_components")
    .select(FIXED_COMPONENT_COLUMNS)
    .eq("product_id", productId)
    .order("fixed_component_code", { ascending: true });

  if (error) databaseFailure("list fixed components");
  return data ?? [];
}

async function queryProductDetailForProduct(
  product: ProductRow,
): Promise<ProductDetail> {
  const [
    options,
    prices,
    materialPriceAdjustments,
    applicableBedAddons,
    wardrobeAddons,
    fixedComponents,
  ] = await Promise.all([
    queryProductOptions(product.id),
    queryProductPrices(product.id),
    queryMaterialPriceAdjustments(product.id),
    queryApplicableBedAddons(product.id, product.product_code),
    queryWardrobeAddons(product.id),
    queryFixedComponents(product.id),
  ]);

  return {
    product,
    options: options.map((group) => ({
      ...group,
      values: group.values.filter((value) =>
        isProductOptionValueAllowed(
          product.product_code,
          group.group_name,
          value.value_key,
        ),
      ),
    })),
    prices: prices.filter((price) =>
      isProductPriceKeyAllowed(product.product_code, price.price_key),
    ),
    materialPriceAdjustments,
    applicableBedAddons,
    wardrobeAddons,
    fixedComponents,
  };
}

async function queryPublicCategoryRoutes(): Promise<PublicCategoryRoute[]> {
  const { data, error } = await createCatalogueClient()
    .from("categories")
    .select(
      "id,category_code,url_path,slug,updated_at,include_in_sitemap",
    )
    .eq("route_status", "ACTIVE")
    .eq("launch_indexable", true)
    .eq("include_in_sitemap", true)
    .order("url_path", { ascending: true });

  if (error) databaseFailure("enumerate public category routes");
  return data ?? [];
}

async function queryPublicProductRoutes(): Promise<PublicProductRoute[]> {
  const { data, error } = await createCatalogueClient()
    .from("products")
    .select("id,product_code,slug,canonical_path,updated_at")
    .order("canonical_path", { ascending: true });

  if (error) databaseFailure("enumerate public product routes");
  return data ?? [];
}

export async function getPublicCategories(): Promise<CategoryRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, CATEGORY_ROUTES_CACHE_TAG);
  return safelyRead("list public categories", queryPublicCategories);
}

export async function getPublicCategoryByPath(
  urlPath: string,
): Promise<CategoryRow | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, categoryCacheTag(urlPath));
  return safelyRead("find public category by path", () =>
    queryPublicCategoryByPath(urlPath),
  );
}

export async function getPublicCategoryProducts(
  categoryId: string,
): Promise<CategoryProductListItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, categoryCacheTag(categoryId));
  return safelyRead("list public category products", () =>
    queryPublicCategoryProducts(categoryId),
  );
}

export async function getPublicCategoryProductsByPath(
  urlPath: string,
): Promise<{ category: CategoryRow; items: CategoryProductListItem[] } | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, categoryCacheTag(urlPath));

  return safelyRead("list public category products by path", async () => {
    const category = await queryPublicCategoryByPath(urlPath);
    if (!category) return null;

    const items = await queryPublicCategoryProducts(category.id);
    return { category, items };
  });
}

export async function getProductBySlug(
  slug: string,
): Promise<ProductRow | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(slug));
  return safelyRead("find product by slug", () => queryProductBySlug(slug));
}

export async function getProductByCode(
  productCode: string,
): Promise<ProductRow | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(productCode));
  return safelyRead("find product by code", () =>
    queryProductByCode(productCode),
  );
}

export async function getProductOptions(
  productId: string,
): Promise<ProductOptionWithValues[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(productId));
  return safelyRead("list product options", () => queryProductOptions(productId));
}

export async function getProductPrices(
  productId: string,
): Promise<ProductPriceRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(productId));
  return safelyRead("list product prices", () => queryProductPrices(productId));
}

export async function getMaterialPriceAdjustments(
  productId: string,
): Promise<MaterialPriceAdjustmentRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(productId));
  return safelyRead("list material price adjustments", () =>
    queryMaterialPriceAdjustments(productId),
  );
}

export async function getApplicableBedAddons(
  productId: string,
): Promise<BedAddonRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(productId));
  return safelyRead("list applicable bed add-ons", () =>
    queryApplicableBedAddons(productId),
  );
}

export async function getWardrobeAddons(
  productId: string,
): Promise<WardrobeAddonRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(productId));
  return safelyRead("list wardrobe add-ons", () =>
    queryWardrobeAddons(productId),
  );
}

export async function getFixedComponents(
  productId: string,
): Promise<FixedComponentRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(productId));
  return safelyRead("list fixed components", () =>
    queryFixedComponents(productId),
  );
}

export async function getProductDetail(
  slug: string,
): Promise<ProductDetail | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(slug));

  return safelyRead("load product detail", async () => {
    const product = await queryProductBySlug(slug);
    if (!product) return null;
    return queryProductDetailForProduct(product);
  });
}

export async function getProductDetailByCode(
  productCode: string,
): Promise<ProductDetail | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, productCacheTag(productCode));

  return safelyRead("load product detail by code", async () => {
    const product = await queryProductByCode(productCode);
    if (!product) return null;
    return queryProductDetailForProduct(product);
  });
}

/**
 * Reads the current catalogue state without the storefront cache. Mutating
 * workflows must use this entry point so availability and pricing are checked
 * again at submission time.
 */
export async function getCurrentProductDetailByCode(
  productCode: string,
): Promise<ProductDetail | null> {
  return safelyRead("load current product detail by code", async () => {
    const product = await queryProductByCode(productCode);
    if (!product) return null;
    return queryProductDetailForProduct(product);
  });
}

export async function getPublicCategoryRoutes(): Promise<PublicCategoryRoute[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, CATEGORY_ROUTES_CACHE_TAG);
  return safelyRead("enumerate public category routes", queryPublicCategoryRoutes);
}

export async function getPublicProductRoutes(): Promise<PublicProductRoute[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, PRODUCT_ROUTES_CACHE_TAG);
  return safelyRead("enumerate public product routes", queryPublicProductRoutes);
}

export type {
  BedAddonRow,
  CategoryRow,
  FixedComponentRow,
  MaterialPriceAdjustmentRow,
  ProductCategoryRow,
  ProductOptionRow,
  ProductOptionValueRow,
  ProductPriceRow,
  ProductRow,
  WardrobeAddonRow,
};
export type {
  CategoryProductListItem,
  ProductDetail,
  ProductOptionWithValues,
  PublicCategoryRoute,
  PublicProductRoute,
} from "./types";

