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
  ProductContentBlock,
  ProductImageRow,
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
import { sortAndMapProductGalleryImages } from "./gallery-sync";
import type {
  CategoryProductListItem,
  ProductDetail,
  ProductGalleryImage,
  ProductOptionWithValues,
  PublicCategoryRoute,
  PublicInternalLinkOption,
  PublicProductRoute,
  PublicProductWithImage,
} from "./types";

const CATEGORY_COLUMNS =
  "id,category_code,parent_id,section,page_level,label,slug,url_path,route_status,launch_indexable,include_in_sitemap,robots_directive,product_count,primary_keyword,secondary_keywords,search_intent,seo_title,seo_title_length,meta_description,meta_description_length,h1,intro_copy,below_grid_copy,content_sections,internal_links,faq,breadcrumb,schema_recommendation,canonical_indexation_rule,implementation_notes,content_status,created_at,updated_at" as const;

const PRODUCT_COLUMNS_BASE =
  "id,product_code,section,subcategory_collection,name,slug,canonical_path,primary_category_id,h1,primary_keyword,secondary_keywords,seo_title,seo_title_length,meta_description,meta_description_length,short_description,full_description,key_features,confirmed_specs,raw_variants_addons,internal_link_targets,faq_prompts,technical_notes,source_url_1,source_url_2,seo_status,content_risk,pricing_basis,from_price_pence,pricing_notes,pricing_source_product_name,seo_qa_status,import_ready,availability,cod_eligible,created_at,updated_at" as const;

const PRODUCT_COLUMNS_LEGACY_SEO =
  `${PRODUCT_COLUMNS_BASE},dimensions,og_title,og_description,robots_directive` as const;

const PRODUCT_COLUMNS =
  `${PRODUCT_COLUMNS_LEGACY_SEO},content_blocks` as const;

function isMissingProductColumnError(
  error: { code?: string | null } | null,
): boolean {
  return error?.code === "42703" || error?.code === "PGRST204";
}

function normalizeProductRowDefaults(row: unknown): ProductRow {
  const raw = row as Record<string, unknown>;
  return {
    ...(raw as ProductRow),
    dimensions: (raw.dimensions as string | null | undefined) ?? null,
    content_blocks: Array.isArray(raw.content_blocks)
      ? (raw.content_blocks as ProductContentBlock[])
      : null,
    og_title: (raw.og_title as string | null | undefined) ?? null,
    og_description: (raw.og_description as string | null | undefined) ?? null,
    robots_directive:
      raw.robots_directive === "noindex,follow" ? "noindex,follow" : "index,follow",
  };
}

async function selectProductsWithColumnFallback<T>(
  initialResult: { data: T | null; error: { code?: string | null } | null },
  runFallbackQuery: (
    columns: string,
  ) => Promise<{ data: unknown; error: { code?: string | null } | null }>,
): Promise<{ data: T | null; error: { code?: string | null } | null }> {
  if (!isMissingProductColumnError(initialResult.error)) {
    return initialResult;
  }

  for (const fallbackColumns of [
    PRODUCT_COLUMNS_LEGACY_SEO,
    PRODUCT_COLUMNS_BASE,
  ]) {
    const res = await runFallbackQuery(fallbackColumns);
    if (!isMissingProductColumnError(res.error)) {
      if (res.error) {
        return { data: null, error: res.error };
      }
      const normalized = Array.isArray(res.data)
        ? res.data.map(normalizeProductRowDefaults)
        : res.data
          ? normalizeProductRowDefaults(res.data)
          : null;
      return { data: normalized as T | null, error: null };
    }
  }

  return initialResult;
}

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

const PRODUCT_IMAGE_COLUMNS =
  "id,product_id,storage_path,public_url,alt_text,sort_order,is_primary,option_value_id,created_at" as const;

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

async function queryProductImagesByProductIds(
  client: ReturnType<typeof createCatalogueClient>,
  productIds: readonly string[],
): Promise<Map<string, ProductGalleryImage[]>> {
  const byProductId = new Map<string, ProductGalleryImage[]>();
  if (!productIds.length) return byProductId;

  const { data, error } = await client
    .from("product_images")
    .select(PRODUCT_IMAGE_COLUMNS)
    .in("product_id", [...productIds])
    .order("is_primary", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") {
      return byProductId;
    }
    databaseFailure("list product images");
  }

  const groupedRaw = new Map<string, ProductImageRow[]>();
  for (const row of (data as ProductImageRow[]) ?? []) {
    const list = groupedRaw.get(row.product_id) ?? [];
    list.push(row);
    groupedRaw.set(row.product_id, list);
  }

  for (const [productId, rows] of groupedRaw.entries()) {
    byProductId.set(productId, sortAndMapProductGalleryImages(rows));
  }

  return byProductId;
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
  const [
    initialProductsRes,
    { data: prices, error: priceError },
    { data: optionGroups, error: groupError },
    imagesByProductId,
  ] = await Promise.all([
    client
      .from("products")
      .select(PRODUCT_COLUMNS)
      .in("id", productIds)
      .eq("import_ready", true),
    client
      .from("product_prices")
      .select(PRODUCT_PRICE_COLUMNS)
      .in("product_id", productIds)
      .order("price_pence", { ascending: true }),
    client
      .from("product_options")
      .select(PRODUCT_OPTION_COLUMNS)
      .in("product_id", productIds)
      .order("display_order", { ascending: true }),
    queryProductImagesByProductIds(client, productIds),
  ]);

  const resolvedProducts = await selectProductsWithColumnFallback(
    initialProductsRes,
    async (columns) =>
      await client
        .from("products")
        .select(columns)
        .in("id", productIds)
        .eq("import_ready", true),
  );

  const products = resolvedProducts.data;
  const productError = resolvedProducts.error;

  if (productError) databaseFailure("list public category products");
  if (priceError) databaseFailure("list public category product prices");
  if (groupError) databaseFailure("list public category product options");

  const optionGroupIds = (optionGroups ?? []).map((g) => g.id);
  let optionValues: ProductOptionValueRow[] = [];
  if (optionGroupIds.length > 0) {
    const { data: values, error: valueError } = await client
      .from("product_option_values")
      .select(PRODUCT_OPTION_VALUE_COLUMNS)
      .in("option_group_id", optionGroupIds)
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (valueError) databaseFailure("list public category option values");
    optionValues = values ?? [];
  }

  const valuesByGroupId = new Map<string, ProductOptionValueRow[]>();
  for (const val of optionValues) {
    const existing = valuesByGroupId.get(val.option_group_id) ?? [];
    existing.push(val);
    valuesByGroupId.set(val.option_group_id, existing);
  }

  const groupsByProductId = new Map<string, ProductOptionRow[]>();
  for (const g of optionGroups ?? []) {
    const existing = groupsByProductId.get(g.product_id) ?? [];
    existing.push(g);
    groupsByProductId.set(g.product_id, existing);
  }

  const pricesByProductId = new Map<string, ProductPriceRow[]>();
  for (const p of prices ?? []) {
    const existing = pricesByProductId.get(p.product_id) ?? [];
    existing.push(p);
    pricesByProductId.set(p.product_id, existing);
  }

  const productsById = new Map(
    (products ?? []).map((product) => [product.id, product]),
  );

  const KNOWN_MATERIALS = [
    "crush_velvet",
    "plush_velvet",
    "linen_fabric",
    "linen",
    "suede",
    "leather",
  ];

  return relationships.flatMap((relation) => {
    const product = productsById.get(relation.product_id);
    if (!product) return [];

    const rawPrices = pricesByProductId.get(product.id) ?? [];
    const priceTiers = rawPrices.filter((price) =>
      isProductPriceKeyAllowed(product.product_code, price.price_key),
    );

    const sizeKeys = new Set<string>();
    const chairKeys = new Set<string>();
    const colourKeys = new Set<string>();
    const materialKeys = new Set<string>();

    for (const tier of priceTiers) {
      if (
        ["single", "small_double", "double", "king_size", "super_king"].includes(
          tier.price_key,
        )
      ) {
        sizeKeys.add(tier.price_key);
      }
      if (["2_seater", "4_seater", "6_seater"].includes(tier.price_key)) {
        chairKeys.add(tier.price_key.replace("_seater", ""));
      }
    }

    const groups = groupsByProductId.get(product.id) ?? [];
    for (const group of groups) {
      const vals = valuesByGroupId.get(group.id) ?? [];
      for (const val of vals) {
        if (
          !isProductOptionValueAllowed(
            product.product_code,
            group.group_name,
            val.value_key,
          )
        ) {
          continue;
        }

        const groupName = group.group_name;
        if (groupName === "Size") {
          sizeKeys.add(val.value_key);
        } else if (groupName === "Chair Count") {
          chairKeys.add(val.value_key);
        } else if (groupName === "Colour" || groupName === "Chair Colour") {
          colourKeys.add(val.value_key.toLowerCase());
        } else if (groupName === "Material") {
          materialKeys.add(val.value_key.toLowerCase());
        } else if (groupName === "Material-linked Colour") {
          const colKey = val.label.toLowerCase().trim().replace(/\s+/g, "_");
          colourKeys.add(colKey);
          for (const mat of KNOWN_MATERIALS) {
            if (val.value_key.startsWith(mat)) {
              materialKeys.add(mat);
              break;
            }
          }
        }
      }
    }

    const productImages = imagesByProductId.get(product.id) ?? [];
    const primaryImage =
      productImages.find((img) => img.isPrimary) ?? productImages[0] ?? null;

    return [
      {
        relation,
        product,
        primaryImageUrl: primaryImage?.publicUrl ?? null,
        primaryImageAlt: primaryImage?.altText || null,
        priceTiers,
        sizeKeys: Array.from(sizeKeys),
        chairKeys: Array.from(chairKeys),
        colourKeys: Array.from(colourKeys),
        materialKeys: Array.from(materialKeys),
      },
    ];
  });
}

async function queryProductBySlug(slug: string): Promise<ProductRow | null> {
  if (!isValidSlug(slug)) return null;

  const client = createCatalogueClient();
  const initialRes = await client
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("slug", slug)
    .eq("import_ready", true)
    .maybeSingle();

  const resolved = await selectProductsWithColumnFallback(
    initialRes,
    async (columns) =>
      await client
        .from("products")
        .select(columns)
        .eq("slug", slug)
        .eq("import_ready", true)
        .maybeSingle(),
  );

  if (resolved.error) databaseFailure("find product by slug");
  return resolved.data;
}

async function queryProductByCode(
  productCode: string,
): Promise<ProductRow | null> {
  if (!isValidProductCode(productCode)) return null;

  const client = createCatalogueClient();
  const initialRes = await client
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("product_code", productCode)
    .eq("import_ready", true)
    .maybeSingle();

  const resolved = await selectProductsWithColumnFallback(
    initialRes,
    async (columns) =>
      await client
        .from("products")
        .select(columns)
        .eq("product_code", productCode)
        .eq("import_ready", true)
        .maybeSingle(),
  );

  if (resolved.error) databaseFailure("find product by code");
  return resolved.data;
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

async function queryProductImages(
  productId: string,
): Promise<ProductGalleryImage[]> {
  if (!isValidUuid(productId)) return [];

  const { data, error } = await createCatalogueClient()
    .from("product_images")
    .select(PRODUCT_IMAGE_COLUMNS)
    .eq("product_id", productId)
    .order("is_primary", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") {
      return [];
    }
    databaseFailure("list product images");
  }

  return sortAndMapProductGalleryImages((data as ProductImageRow[]) ?? []);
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
    images,
  ] = await Promise.all([
    queryProductOptions(product.id),
    queryProductPrices(product.id),
    queryMaterialPriceAdjustments(product.id),
    queryApplicableBedAddons(product.id, product.product_code),
    queryWardrobeAddons(product.id),
    queryFixedComponents(product.id),
    queryProductImages(product.id),
  ]);

  const primaryImage =
    images.find((img) => img.isPrimary) ?? images[0] ?? null;

  return {
    product,
    images,
    primaryImageUrl: primaryImage?.publicUrl ?? null,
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
    .eq("import_ready", true)
    .order("canonical_path", { ascending: true });

  if (error) databaseFailure("enumerate public product routes");
  return data ?? [];
}

async function queryPublicInternalLinkDirectory(): Promise<
  PublicInternalLinkOption[]
> {
  const client = createCatalogueClient();
  const [categoriesRes, productsRes] = await Promise.all([
    client
      .from("categories")
      .select("label,url_path")
      .eq("route_status", "ACTIVE")
      .eq("launch_indexable", true)
      .order("label", { ascending: true }),
    client
      .from("products")
      .select("name,canonical_path")
      .eq("import_ready", true)
      .order("name", { ascending: true }),
  ]);

  if (categoriesRes.error) databaseFailure("list category link targets");
  if (productsRes.error) databaseFailure("list product link targets");

  const seenPaths = new Set<string>();
  const options: PublicInternalLinkOption[] = [];

  for (const cat of categoriesRes.data ?? []) {
    if (!cat.url_path || seenPaths.has(cat.url_path)) continue;
    seenPaths.add(cat.url_path);
    options.push({
      label: cat.label,
      path: cat.url_path,
      kind: "category",
    });
  }

  for (const prod of productsRes.data ?? []) {
    if (!prod.canonical_path || seenPaths.has(prod.canonical_path)) continue;
    seenPaths.add(prod.canonical_path);
    options.push({
      label: prod.name,
      path: prod.canonical_path,
      kind: "product",
    });
  }

  return options;
}

async function queryAllPublicProducts(): Promise<PublicProductWithImage[]> {
  const client = createCatalogueClient();
  const [initialProductsRes, imagesRes] = await Promise.all([
    client
      .from("products")
      .select(PRODUCT_COLUMNS)
      .eq("import_ready", true)
      .order("name", { ascending: true }),
    client
      .from("product_images")
      .select(PRODUCT_IMAGE_COLUMNS)
      .order("is_primary", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const productsRes = await selectProductsWithColumnFallback(
    initialProductsRes,
    async (columns) =>
      await client
        .from("products")
        .select(columns)
        .eq("import_ready", true)
        .order("name", { ascending: true }),
  );

  if (productsRes.error) databaseFailure("list all public products");

  const primaryByProductId = new Map<string, ProductGalleryImage>();
  if (!imagesRes.error) {
    const groupedRaw = new Map<string, ProductImageRow[]>();
    for (const row of (imagesRes.data as ProductImageRow[]) ?? []) {
      const list = groupedRaw.get(row.product_id) ?? [];
      list.push(row);
      groupedRaw.set(row.product_id, list);
    }
    for (const [productId, rows] of groupedRaw.entries()) {
      const sorted = sortAndMapProductGalleryImages(rows);
      const primary = sorted.find((img) => img.isPrimary) ?? sorted[0];
      if (primary) {
        primaryByProductId.set(productId, primary);
      }
    }
  } else if (
    imagesRes.error.code !== "PGRST205" &&
    imagesRes.error.code !== "42P01"
  ) {
    databaseFailure("list product images");
  }

  return (productsRes.data ?? []).map((product) => {
    const primary = primaryByProductId.get(product.id);
    return {
      ...product,
      primaryImageUrl: primary?.publicUrl ?? null,
      primaryImageAlt: primary?.altText || null,
    };
  });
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

export async function getPublicInternalLinkDirectory(): Promise<
  PublicInternalLinkOption[]
> {
  "use cache";
  cacheLife("hours");
  cacheTag(
    CATALOGUE_CACHE_TAG,
    CATEGORY_ROUTES_CACHE_TAG,
    PRODUCT_ROUTES_CACHE_TAG,
  );
  return safelyRead(
    "list public internal link directory",
    queryPublicInternalLinkDirectory,
  );
}

export async function getAllPublicProducts(): Promise<PublicProductWithImage[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOGUE_CACHE_TAG, PRODUCT_ROUTES_CACHE_TAG);
  return safelyRead("list all public products", queryAllPublicProducts);
}

export type {
  BedAddonRow,
  CategoryRow,
  FixedComponentRow,
  MaterialPriceAdjustmentRow,
  ProductCategoryRow,
  ProductImageRow,
  ProductOptionRow,
  ProductOptionValueRow,
  ProductPriceRow,
  ProductRow,
  WardrobeAddonRow,
};
export type {
  CategoryProductListItem,
  ProductDetail,
  ProductGalleryImage,
  ProductOptionWithValues,
  PublicCategoryRoute,
  PublicInternalLinkOption,
  PublicProductRoute,
  PublicProductWithImage,
} from "./types";

