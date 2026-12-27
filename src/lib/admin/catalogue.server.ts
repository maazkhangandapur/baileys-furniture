import "server-only";

import { createOrderBackendClient } from "@/lib/orders/database.server";
import { createClient } from "@/lib/supabase/server";
import {
  authorizeDeliveryZoneAdmin,
  type AuthenticatedAdminUser,
} from "./authorization";
import { isSharedBedAddonApplicableToProduct } from "@/lib/pricing/shared-addon-applicability";
import type {
  BedAddonRow,
  MaterialPriceAdjustmentRow,
  ProductRow,
} from "@/types/database";
import {
  isValidUuid,
} from "./product-media-contract";
import {
  fetchProductMediaPayloadForBackend,
} from "./product-media.server";
import {
  validateProductDetailsInput,
  type AdminProductEditorData,
} from "./product-editor-contract";
import {
  calculateSyncedProductPrices,
  computeMinFromPricePence,
  validateBedAddonPriceInput,
  validateMaterialAdjustmentInput,
  validateProductTierPricesInput,
  validateProductUpdateInput,
  validateWardrobeAddonPriceInput,
  type AdminBedAddonRow,
  type AdminCatalogueProduct,
  type AdminMaterialAdjustmentRow,
  type AdminPricingAddonsData,
  type AdminProductPriceRow,
  type AdminProductSummary,
  type AdminWardrobeAddonRow,
  type ExistingPriceRow,
  type ProductPriceUpdateTarget,
  type UpdateBedAddonPriceInput,
  type UpdateMaterialAdjustmentInput,
  type UpdateProductInput,
  type UpdateProductTierPriceItem,
  type UpdateProductTierPricesInput,
  type UpdateWardrobeAddonPriceInput,
} from "./catalogue-contract";

export type {
  AdminBedAddonRow,
  AdminCatalogueProduct,
  AdminMaterialAdjustmentRow,
  AdminPricingAddonsData,
  AdminProductPriceRow,
  AdminProductSummary,
  AdminWardrobeAddonRow,
  ExistingPriceRow,
  ProductPriceUpdateTarget,
  UpdateBedAddonPriceInput,
  UpdateMaterialAdjustmentInput,
  UpdateProductInput,
  UpdateProductTierPriceItem,
  UpdateProductTierPricesInput,
  UpdateWardrobeAddonPriceInput,
};
export {
  calculateSyncedProductPrices,
  computeMinFromPricePence,
  formatPenceToPounds,
  formatPriceKeyLabel,
  parsePoundsToPence,
  validateBedAddonPriceInput,
  validateMaterialAdjustmentInput,
  validateProductTierPricesInput,
  validateProductUpdateInput,
  validateWardrobeAddonPriceInput,
} from "./catalogue-contract";

export async function getCatalogueAdminContext() {
  const supabase = await createClient();
  const user = await authorizeDeliveryZoneAdmin({
    async getAuthenticatedUser(): Promise<AuthenticatedAdminUser | null> {
      const { data, error } = await supabase.auth.getUser();
      if (error) return null;
      return data.user ? { id: data.user.id } : null;
    },
    async isConfiguredOwner(): Promise<boolean> {
      const { data, error } = await supabase.rpc("is_delivery_zone_owner");
      if (error) throw error;
      return data === true;
    },
  });
  return { supabase, user };
}

async function loadProductSummaryById(
  backend: ReturnType<typeof createOrderBackendClient>,
  productId: string,
): Promise<AdminProductSummary> {
  const { data: product, error: productError } = await backend
    .from("products")
    .select(
      "id, product_code, name, slug, canonical_path, pricing_basis, from_price_pence, availability, cod_eligible, import_ready, updated_at",
    )
    .eq("id", productId)
    .maybeSingle();

  if (productError || !product) {
    throw new Error(`Product not found: ${productError?.message || productId}`);
  }

  const [
    pricesRes,
    bedTargetedRes,
    bedSharedRes,
    matRes,
    wardRes,
    prodCatsRes,
    allCatsRes,
    imagesRes,
  ] = await Promise.all([
    backend
      .from("product_prices")
      .select("id, price_code, price_key, price_pence, from_price_pence")
      .eq("product_id", productId)
      .order("price_pence", { ascending: true }),
    backend
      .from("bed_addons")
      .select(
        "id, addon_group, option_name, option_detail, size, price_pence, target_product_id, updated_at",
      )
      .eq("target_product_id", productId)
      .order("addon_group", { ascending: true })
      .order("option_name", { ascending: true }),
    backend
      .from("bed_addons")
      .select(
        "id, addon_group, option_name, option_detail, size, price_pence, target_product_id, updated_at",
      )
      .is("target_product_id", null)
      .order("addon_group", { ascending: true })
      .order("option_name", { ascending: true }),
    backend
      .from("material_price_adjustments")
      .select("id, product_id, material, size, adjustment_pence, updated_at")
      .eq("product_id", productId)
      .order("material", { ascending: true })
      .order("size", { ascending: true }),
    backend
      .from("wardrobe_addons")
      .select(
        "id, complete_set_product_id, addon_item, addon_price_pence, updated_at, products:complete_set_product_id(name)",
      )
      .eq("complete_set_product_id", productId)
      .order("addon_item", { ascending: true }),
    backend
      .from("product_categories")
      .select("category_id")
      .eq("product_id", productId),
    backend.from("categories").select("id, url_path, parent_id"),
    backend
      .from("product_images")
      .select("public_url, is_primary, sort_order, created_at")
      .eq("product_id", productId)
      .order("is_primary", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const catMap = new Map<
    string,
    { id: string; url_path: string; parent_id: string | null }
  >();
  for (const c of (allCatsRes.data as Array<{
    id: string;
    url_path: string;
    parent_id: string | null;
  }>) ?? []) {
    catMap.set(c.id, c);
  }
  const categoryPaths = new Set<string>();
  for (const r of (prodCatsRes.data as Array<{ category_id: string }>) ?? []) {
    let cat = catMap.get(r.category_id);
    while (cat) {
      categoryPaths.add(cat.url_path);
      cat = cat.parent_id ? catMap.get(cat.parent_id) : undefined;
    }
  }

  const targeted = (bedTargetedRes.data ?? []).map((b) => ({
    ...b,
    isShared: false,
  }));
  const shared = (bedSharedRes.data ?? [])
    .filter((b) =>
      isSharedBedAddonApplicableToProduct(product.product_code, b as BedAddonRow),
    )
    .map((b) => ({ ...b, isShared: true }));

  const deduplicatedMaterials: AdminMaterialAdjustmentRow[] = [];
  const seenMaterialKeys = new Set<string>();
  for (const m of (matRes.data as MaterialPriceAdjustmentRow[]) ?? []) {
    const key = `${m.material}__${m.size}`;
    if (!seenMaterialKeys.has(key)) {
      seenMaterialKeys.add(key);
      deduplicatedMaterials.push({
        id: m.id,
        product_id: m.product_id,
        material: m.material,
        size: m.size,
        adjustment_pence: m.adjustment_pence,
        updated_at: m.updated_at,
      });
    }
  }

  const wardrobeList: AdminWardrobeAddonRow[] = (wardRes.data ?? []).map((w) => {
    const productsRel = w.products as
      | { name?: string }
      | Array<{ name?: string }>
      | null;
    const name = Array.isArray(productsRel)
      ? productsRel[0]?.name
      : productsRel?.name;
    return {
      id: w.id,
      complete_set_product_id: w.complete_set_product_id,
      complete_set_product_name: name || "Complete Wardrobe Set",
      addon_item: w.addon_item,
      addon_price_pence: w.addon_price_pence,
      updated_at: w.updated_at,
    };
  });

  const productImages = imagesRes.error ? [] : (imagesRes.data ?? []);
  const primaryImage =
    productImages.find((img) => img.is_primary) ?? productImages[0] ?? null;

  return {
    ...product,
    category_paths: Array.from(categoryPaths),
    imageCount: productImages.length,
    primaryImageUrl: primaryImage?.public_url ?? null,
    prices: (pricesRes.data as AdminProductPriceRow[]) ?? [],
    bedAddons: [...targeted, ...shared],
    materialAdjustments: deduplicatedMaterials,
    wardrobeAddons: wardrobeList,
  } as AdminProductSummary;
}

export async function listProductsForOwner(): Promise<AdminProductSummary[]> {
  const { supabase } = await getCatalogueAdminContext();

  const [
    productsRes,
    pricesRes,
    bedRes,
    materialRes,
    wardrobeRes,
    prodCatsRes,
    allCatsRes,
    imagesRes,
  ] = await Promise.all([
    supabase
      .from("products")
      .select(
        "id, product_code, name, slug, canonical_path, pricing_basis, from_price_pence, availability, cod_eligible, import_ready, updated_at",
      )
      .order("name", { ascending: true }),
    supabase
      .from("product_prices")
      .select(
        "id, product_id, price_code, price_key, price_pence, from_price_pence",
      )
      .order("price_pence", { ascending: true }),
    supabase
      .from("bed_addons")
      .select(
        "id, addon_group, option_name, option_detail, size, price_pence, target_product_id, updated_at",
      )
      .order("addon_group", { ascending: true })
      .order("option_name", { ascending: true })
      .order("size", { ascending: true, nullsFirst: false }),
    supabase
      .from("material_price_adjustments")
      .select("id, product_id, material, size, adjustment_pence, updated_at")
      .order("material", { ascending: true })
      .order("size", { ascending: true }),
    supabase
      .from("wardrobe_addons")
      .select(
        "id, complete_set_product_id, addon_item, addon_price_pence, updated_at, products:complete_set_product_id(name)",
      )
      .order("addon_item", { ascending: true }),
    supabase
      .from("product_categories")
      .select("product_id, category_id"),
    supabase
      .from("categories")
      .select("id, url_path, parent_id"),
    supabase
      .from("product_images")
      .select("product_id, public_url, is_primary, sort_order, created_at")
      .order("is_primary", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (productsRes.error) {
    throw new Error(`Products could not be loaded: ${productsRes.error.message}`);
  }
  if (pricesRes.error) {
    throw new Error(`Product prices could not be loaded: ${pricesRes.error.message}`);
  }
  if (bedRes.error) {
    throw new Error(`Bed add-ons could not be loaded: ${bedRes.error.message}`);
  }
  if (materialRes.error) {
    throw new Error(
      `Material adjustments could not be loaded: ${materialRes.error.message}`,
    );
  }
  if (wardrobeRes.error) {
    throw new Error(
      `Wardrobe add-ons could not be loaded: ${wardrobeRes.error.message}`,
    );
  }
  if (prodCatsRes.error) {
    throw new Error(
      `Product categories could not be loaded: ${prodCatsRes.error.message}`,
    );
  }
  if (allCatsRes.error) {
    throw new Error(
      `Categories could not be loaded: ${allCatsRes.error.message}`,
    );
  }

  // 1. Group prices by product_id
  const pricesByProductId = new Map<string, AdminProductPriceRow[]>();
  for (const row of pricesRes.data ?? []) {
    const list = pricesByProductId.get(row.product_id) ?? [];
    list.push({
      id: row.id,
      price_code: row.price_code,
      price_key: row.price_key,
      price_pence: row.price_pence,
      from_price_pence: row.from_price_pence,
    });
    pricesByProductId.set(row.product_id, list);
  }

  // 2. Separate targeted vs shared bed add-ons
  const targetedBedAddonsByProductId = new Map<string, AdminBedAddonRow[]>();
  const sharedBedAddons: AdminBedAddonRow[] = [];
  for (const addon of (bedRes.data as BedAddonRow[]) ?? []) {
    if (addon.target_product_id) {
      const list =
        targetedBedAddonsByProductId.get(addon.target_product_id) ?? [];
      list.push({
        id: addon.id,
        addon_group: addon.addon_group,
        option_name: addon.option_name,
        option_detail: addon.option_detail,
        size: addon.size,
        price_pence: addon.price_pence,
        target_product_id: addon.target_product_id,
        isShared: false,
        updated_at: addon.updated_at,
      });
      targetedBedAddonsByProductId.set(addon.target_product_id, list);
    } else {
      sharedBedAddons.push({
        id: addon.id,
        addon_group: addon.addon_group,
        option_name: addon.option_name,
        option_detail: addon.option_detail,
        size: addon.size,
        price_pence: addon.price_pence,
        target_product_id: null,
        isShared: true,
        updated_at: addon.updated_at,
      });
    }
  }

  // 3. Group material_price_adjustments by product_id
  const materialsByProductId = new Map<string, AdminMaterialAdjustmentRow[]>();
  for (const m of (materialRes.data as MaterialPriceAdjustmentRow[]) ?? []) {
    const list = materialsByProductId.get(m.product_id) ?? [];
    list.push({
      id: m.id,
      product_id: m.product_id,
      material: m.material,
      size: m.size,
      adjustment_pence: m.adjustment_pence,
      updated_at: m.updated_at,
    });
    materialsByProductId.set(m.product_id, list);
  }

  // 4. Group wardrobe_addons by complete_set_product_id
  const wardrobesBySetId = new Map<string, AdminWardrobeAddonRow[]>();
  for (const w of wardrobeRes.data ?? []) {
    const list = wardrobesBySetId.get(w.complete_set_product_id) ?? [];
    const productsRel = w.products as
      | { name?: string }
      | Array<{ name?: string }>
      | null;
    const setName = Array.isArray(productsRel)
      ? productsRel[0]?.name
      : productsRel?.name;
    list.push({
      id: w.id,
      complete_set_product_id: w.complete_set_product_id,
      complete_set_product_name: setName || "Complete Wardrobe Set",
      addon_item: w.addon_item,
      addon_price_pence: w.addon_price_pence,
      updated_at: w.updated_at,
    });
    wardrobesBySetId.set(w.complete_set_product_id, list);
  }

  // 5. Group category paths by product_id including ancestor paths
  const categoryById = new Map<
    string,
    { id: string; url_path: string; parent_id: string | null }
  >();
  for (const c of (allCatsRes.data as Array<{
    id: string;
    url_path: string;
    parent_id: string | null;
  }>) ?? []) {
    categoryById.set(c.id, c);
  }

  const categoryPathsByProductId = new Map<string, Set<string>>();
  for (const r of (prodCatsRes.data as Array<{
    product_id: string;
    category_id: string;
  }>) ?? []) {
    const set =
      categoryPathsByProductId.get(r.product_id) ?? new Set<string>();
    let cat = categoryById.get(r.category_id);
    while (cat) {
      set.add(cat.url_path);
      cat = cat.parent_id ? categoryById.get(cat.parent_id) : undefined;
    }
    categoryPathsByProductId.set(r.product_id, set);
  }

  // 6. Group product_images summary by product_id
  const imagesByProductId = new Map<
    string,
    { count: number; primaryUrl: string | null }
  >();
  if (!imagesRes.error) {
    for (const img of (imagesRes.data as Array<{
      product_id: string;
      public_url: string;
      is_primary: boolean;
    }>) ?? []) {
      const existing = imagesByProductId.get(img.product_id);
      if (!existing) {
        imagesByProductId.set(img.product_id, {
          count: 1,
          primaryUrl: img.public_url,
        });
      } else {
        existing.count += 1;
        if (img.is_primary) {
          existing.primaryUrl = img.public_url;
        }
      }
    }
  } else if (
    imagesRes.error.code !== "PGRST205" &&
    imagesRes.error.code !== "42P01"
  ) {
    throw new Error(
      `Product images could not be loaded: ${imagesRes.error.message}`,
    );
  }

  return (productsRes.data ?? []).map((product) => {
    const targeted = targetedBedAddonsByProductId.get(product.id) ?? [];
    const shared = sharedBedAddons
      .filter((addon) =>
        isSharedBedAddonApplicableToProduct(
          product.product_code,
          addon as BedAddonRow,
        ),
      )
      .map((a) => ({ ...a, isShared: true }));

    const combinedBedAddons = [...targeted, ...shared];

    // Deduplicate materials by material + size
    const rawMaterials = materialsByProductId.get(product.id) ?? [];
    const seenMaterialKeys = new Set<string>();
    const deduplicatedMaterials: AdminMaterialAdjustmentRow[] = [];
    for (const m of rawMaterials) {
      const key = `${m.material}__${m.size}`;
      if (!seenMaterialKeys.has(key)) {
        seenMaterialKeys.add(key);
        deduplicatedMaterials.push(m);
      }
    }

    const wardrobeList = wardrobesBySetId.get(product.id) ?? [];
    const mediaSummary = imagesByProductId.get(product.id);

    return {
      ...product,
      category_paths: Array.from(
        categoryPathsByProductId.get(product.id) ?? [],
      ),
      imageCount: mediaSummary?.count ?? 0,
      primaryImageUrl: mediaSummary?.primaryUrl ?? null,
      prices: pricesByProductId.get(product.id) ?? [],
      bedAddons: combinedBedAddons,
      materialAdjustments: deduplicatedMaterials,
      wardrobeAddons: wardrobeList,
    } as AdminProductSummary;
  });
}

export async function updateProductForOwner(
  rawInput: unknown,
): Promise<AdminProductSummary> {
  // 1. Authorize admin session and owner allowlist
  await getCatalogueAdminContext();

  // 2. Validate update payload
  const input = validateProductUpdateInput(rawInput);

  // 3. Mutate via service-role backend client (bypasses SELECT-only public RLS under verified owner context)
  const backend = createOrderBackendClient();
  const now = new Date().toISOString();

  // 4. Fetch existing product to obtain pricing basis and current from_price_pence
  const { data: existingProduct, error: productFetchError } = await backend
    .from("products")
    .select("id, pricing_basis, from_price_pence")
    .eq("id", input.productId)
    .maybeSingle();

  if (productFetchError || !existingProduct) {
    throw new Error(
      `Product not found: ${productFetchError?.message || "Invalid product ID"}`,
    );
  }

  // 5. Fetch existing product prices for this product
  const { data: existingPrices, error: pricesFetchError } = await backend
    .from("product_prices")
    .select("id, price_key, price_pence, from_price_pence")
    .eq("product_id", input.productId);

  if (pricesFetchError) {
    throw new Error(
      `Failed to load product prices: ${pricesFetchError.message}`,
    );
  }

  // 6. Calculate synced price rows and derive authoritative min(price_pence)
  const priceUpdates = calculateSyncedProductPrices({
    pricingBasis: existingProduct.pricing_basis,
    currentProductFromPricePence: existingProduct.from_price_pence,
    newFromPricePence: input.from_price_pence,
    existingPrices: (existingPrices as ExistingPriceRow[]) ?? [],
  });

  const updatedPriceById = new Map(
    priceUpdates.map((target) => [target.id, target.price_pence]),
  );
  const authoritativeFromPricePence =
    existingPrices && existingPrices.length > 0
      ? Math.min(
          ...existingPrices.map(
            (row) => updatedPriceById.get(row.id) ?? row.price_pence,
          ),
        )
      : input.from_price_pence;

  // 7. Update public.products
  const { data: updatedProduct, error: productUpdateError } = await backend
    .from("products")
    .update({
      availability: input.availability,
      cod_eligible: input.cod_eligible,
      from_price_pence: authoritativeFromPricePence,
      updated_at: now,
    })
    .eq("id", input.productId)
    .select(
      "id, product_code, name, slug, canonical_path, pricing_basis, from_price_pence, availability, cod_eligible, import_ready, updated_at",
    )
    .maybeSingle();

  if (productUpdateError || !updatedProduct) {
    throw new Error(
      `Failed to update product: ${productUpdateError?.message || "Product update failed"}`,
    );
  }

  // 8. Update public.product_prices rows and keep from_price_pence aligned
  for (const target of priceUpdates) {
    const { error: priceUpdateError } = await backend
      .from("product_prices")
      .update({
        price_pence: target.price_pence,
        from_price_pence: authoritativeFromPricePence,
        updated_at: now,
      })
      .eq("id", target.id);

    if (priceUpdateError) {
      throw new Error(
        `Failed to update product price (${target.id}): ${priceUpdateError.message}`,
      );
    }
  }

  for (const existing of (existingPrices as ExistingPriceRow[]) ?? []) {
    if (
      !updatedPriceById.has(existing.id) &&
      existing.from_price_pence !== authoritativeFromPricePence
    ) {
      const { error: syncError } = await backend
        .from("product_prices")
        .update({
          from_price_pence: authoritativeFromPricePence,
          updated_at: now,
        })
        .eq("id", existing.id);

      if (syncError) {
        throw new Error(
          `Failed to sync from_price_pence on row (${existing.id}): ${syncError.message}`,
        );
      }
    }
  }

  // 9. Return refreshed product summary with all applicable pricing & add-ons
  return await loadProductSummaryById(backend, input.productId);
}

export async function updateProductTierPricesForOwner(
  rawInput: unknown,
): Promise<AdminProductSummary> {
  // 1. Enforce authorizeDeliveryZoneAdmin() first
  await getCatalogueAdminContext();

  // 2. Validate input
  const input = validateProductTierPricesInput(rawInput);

  // 3. Mutate via service-role backend client
  const backend = createOrderBackendClient();
  const now = new Date().toISOString();

  // 4. Fetch existing product
  const { data: existingProduct, error: productFetchError } = await backend
    .from("products")
    .select(
      "id, product_code, name, slug, canonical_path, pricing_basis, from_price_pence, availability, cod_eligible, import_ready, updated_at",
    )
    .eq("id", input.productId)
    .maybeSingle();

  if (productFetchError || !existingProduct) {
    throw new Error(
      `Product not found: ${productFetchError?.message || "Invalid product ID"}`,
    );
  }

  // 5. Fetch existing prices for this product to verify ownership
  const { data: existingPrices, error: pricesFetchError } = await backend
    .from("product_prices")
    .select(
      "id, product_id, price_code, price_key, price_pence, from_price_pence",
    )
    .eq("product_id", input.productId);

  if (pricesFetchError || !existingPrices || existingPrices.length === 0) {
    throw new Error(
      `Failed to load product prices: ${pricesFetchError?.message || "No prices found for product"}`,
    );
  }

  const existingPriceIds = new Set(existingPrices.map((p) => p.id));
  for (const tier of input.tierPrices) {
    if (!existingPriceIds.has(tier.id)) {
      throw new Error(
        `Price row ${tier.id} does not belong to product ${input.productId}.`,
      );
    }
  }

  // 6. Compute new minimum from_price_pence across all tiers
  const priceMap = new Map(existingPrices.map((p) => [p.id, p.price_pence]));
  for (const tier of input.tierPrices) {
    priceMap.set(tier.id, tier.price_pence);
  }
  const minFromPricePence = computeMinFromPricePence(
    Array.from(priceMap.values()).map((price_pence) => ({ price_pence })),
  );

  // 7. Update each submitted product_prices row
  for (const tier of input.tierPrices) {
    const { error: tierError } = await backend
      .from("product_prices")
      .update({
        price_pence: tier.price_pence,
        from_price_pence: minFromPricePence,
        updated_at: now,
      })
      .eq("id", tier.id);

    if (tierError) {
      throw new Error(
        `Failed to update price tier ${tier.id}: ${tierError.message}`,
      );
    }
  }

  // Sync from_price_pence on any unsubmitted price rows for this product
  const submittedIds = new Set(input.tierPrices.map((t) => t.id));
  for (const existing of existingPrices) {
    if (
      !submittedIds.has(existing.id) &&
      existing.from_price_pence !== minFromPricePence
    ) {
      const { error: syncError } = await backend
        .from("product_prices")
        .update({
          from_price_pence: minFromPricePence,
          updated_at: now,
        })
        .eq("id", existing.id);

      if (syncError) {
        throw new Error(
          `Failed to sync from_price_pence on row ${existing.id}: ${syncError.message}`,
        );
      }
    }
  }

  // 8. Update public.products (from_price_pence, updated_at)
  const { data: updatedProduct, error: productUpdateError } = await backend
    .from("products")
    .update({
      from_price_pence: minFromPricePence,
      updated_at: now,
    })
    .eq("id", input.productId)
    .select(
      "id, product_code, name, slug, canonical_path, pricing_basis, from_price_pence, availability, cod_eligible, import_ready, updated_at",
    )
    .maybeSingle();

  if (productUpdateError || !updatedProduct) {
    throw new Error(
      `Failed to update product base price: ${productUpdateError?.message || "Update failed"}`,
    );
  }

  // 9. Return refreshed product summary with all applicable pricing & add-ons
  return await loadProductSummaryById(backend, input.productId);
}

export async function listPricingAddonsForOwner(): Promise<AdminPricingAddonsData> {
  await getCatalogueAdminContext();
  const backend = createOrderBackendClient();

  // Fetch bed_addons, material_price_adjustments, and wardrobe_addons concurrently
  const [bedResult, materialResult, wardrobeResult] = await Promise.all([
    backend
      .from("bed_addons")
      .select(
        "id, addon_group, option_name, option_detail, size, price_pence, target_product_id, updated_at",
      )
      .order("addon_group", { ascending: true })
      .order("option_name", { ascending: true })
      .order("size", { ascending: true, nullsFirst: false }),
    backend
      .from("material_price_adjustments")
      .select("id, material, size, adjustment_pence, updated_at")
      .order("material", { ascending: true })
      .order("size", { ascending: true }),
    backend
      .from("wardrobe_addons")
      .select(
        "id, complete_set_product_id, addon_item, addon_price_pence, updated_at, products:complete_set_product_id(name)",
      )
      .order("addon_item", { ascending: true }),
  ]);

  if (bedResult.error) {
    throw new Error(`Failed to load bed add-ons: ${bedResult.error.message}`);
  }
  if (materialResult.error) {
    throw new Error(
      `Failed to load material adjustments: ${materialResult.error.message}`,
    );
  }
  if (wardrobeResult.error) {
    throw new Error(
      `Failed to load wardrobe add-ons: ${wardrobeResult.error.message}`,
    );
  }

  const wardrobeAddons: AdminWardrobeAddonRow[] = (
    wardrobeResult.data ?? []
  ).map((row) => {
    const productsRel = row.products as
      | { name?: string }
      | Array<{ name?: string }>
      | null;
    const name = Array.isArray(productsRel)
      ? productsRel[0]?.name
      : productsRel?.name;

    return {
      id: row.id,
      complete_set_product_id: row.complete_set_product_id,
      complete_set_product_name: name || "Complete Wardrobe Set",
      addon_item: row.addon_item,
      addon_price_pence: row.addon_price_pence,
      updated_at: row.updated_at,
    };
  });

  return {
    bedAddons: (bedResult.data as AdminBedAddonRow[]) ?? [],
    materialAdjustments:
      (materialResult.data as AdminMaterialAdjustmentRow[]) ?? [],
    wardrobeAddons,
  };
}

export async function updateBedAddonPriceForOwner(
  rawInput: unknown,
): Promise<AdminBedAddonRow> {
  await getCatalogueAdminContext();
  const input = validateBedAddonPriceInput(rawInput);
  const backend = createOrderBackendClient();
  const now = new Date().toISOString();

  const { data, error } = await backend
    .from("bed_addons")
    .update({
      price_pence: input.price_pence,
      updated_at: now,
    })
    .eq("id", input.id)
    .select(
      "id, addon_group, option_name, option_detail, size, price_pence, target_product_id, updated_at",
    )
    .maybeSingle();

  if (error || !data) {
    throw new Error(
      `Failed to update bed add-on: ${error?.message || "Record not found"}`,
    );
  }

  return data as AdminBedAddonRow;
}

export async function updateMaterialAdjustmentForOwner(
  rawInput: unknown,
): Promise<AdminMaterialAdjustmentRow> {
  await getCatalogueAdminContext();
  const input = validateMaterialAdjustmentInput(rawInput);
  const backend = createOrderBackendClient();
  const now = new Date().toISOString();

  const { data: updated, error: updateError } = await backend
    .from("material_price_adjustments")
    .update({
      adjustment_pence: input.adjustment_pence,
      updated_at: now,
    })
    .eq("id", input.id)
    .select("id, product_id, material, size, adjustment_pence, updated_at")
    .maybeSingle();

  if (updateError) {
    throw new Error(
      `Failed to update material adjustment: ${updateError.message}`,
    );
  }

  if (!updated) {
    throw new Error("Material adjustment not found: Record not found");
  }

  return updated as AdminMaterialAdjustmentRow;
}

export async function updateWardrobeAddonPriceForOwner(
  rawInput: unknown,
): Promise<AdminWardrobeAddonRow> {
  await getCatalogueAdminContext();
  const input = validateWardrobeAddonPriceInput(rawInput);
  const backend = createOrderBackendClient();
  const now = new Date().toISOString();

  const { data, error } = await backend
    .from("wardrobe_addons")
    .update({
      addon_price_pence: input.addon_price_pence,
      updated_at: now,
    })
    .eq("id", input.id)
    .select(
      "id, complete_set_product_id, addon_item, addon_price_pence, updated_at, products:complete_set_product_id(name)",
    )
    .maybeSingle();

  if (error || !data) {
    throw new Error(
      `Failed to update wardrobe add-on: ${error?.message || "Record not found"}`,
    );
  }

  const productsRel = data.products as
    | { name?: string }
    | Array<{ name?: string }>
    | null;
  const name = Array.isArray(productsRel)
    ? productsRel[0]?.name
    : productsRel?.name;

  return {
    id: data.id,
    complete_set_product_id: data.complete_set_product_id,
    complete_set_product_name: name || "Complete Wardrobe Set",
    addon_item: data.addon_item,
    addon_price_pence: data.addon_price_pence,
    updated_at: data.updated_at,
  };
}

const EDITOR_PRODUCT_COLUMNS_BASE =
  "id, product_code, section, subcategory_collection, name, slug, canonical_path, primary_category_id, h1, primary_keyword, secondary_keywords, seo_title, seo_title_length, meta_description, meta_description_length, short_description, full_description, key_features, confirmed_specs, raw_variants_addons, internal_link_targets, faq_prompts, technical_notes, source_url_1, source_url_2, seo_status, content_risk, pricing_basis, from_price_pence, pricing_notes, pricing_source_product_name, seo_qa_status, import_ready, availability, cod_eligible, created_at, updated_at" as const;

const EDITOR_PRODUCT_COLUMNS_LEGACY_SEO =
  `${EDITOR_PRODUCT_COLUMNS_BASE}, dimensions, og_title, og_description, robots_directive` as const;

const EDITOR_PRODUCT_COLUMNS =
  `${EDITOR_PRODUCT_COLUMNS_LEGACY_SEO}, content_blocks` as const;

export async function getProductForEditor(
  productId: string,
): Promise<AdminProductEditorData | null> {
  await getCatalogueAdminContext();

  if (!isValidUuid(productId)) {
    return null;
  }

  const backend = createOrderBackendClient();

  let { data: product, error } = await backend
    .from("products")
    .select(EDITOR_PRODUCT_COLUMNS)
    .eq("id", productId)
    .maybeSingle();

  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    const legacySeoRes = await backend
      .from("products")
      .select(EDITOR_PRODUCT_COLUMNS_LEGACY_SEO)
      .eq("id", productId)
      .maybeSingle();

    if (
      legacySeoRes.error &&
      (legacySeoRes.error.code === "42703" || legacySeoRes.error.code === "PGRST204")
    ) {
      const fallback = await backend
        .from("products")
        .select(EDITOR_PRODUCT_COLUMNS_BASE)
        .eq("id", productId)
        .maybeSingle();
      error = fallback.error;
      product = fallback.data
        ? ({
            ...fallback.data,
            dimensions: null,
            content_blocks: null,
            og_title: null,
            og_description: null,
            robots_directive: "index,follow",
          } as typeof product)
        : null;
    } else {
      error = legacySeoRes.error;
      product = legacySeoRes.data
        ? ({
            ...legacySeoRes.data,
            content_blocks: null,
          } as typeof product)
        : null;
    }
  }

  if (error) {
    throw new Error(`Product could not be loaded: ${error.message}`);
  }

  if (!product) {
    return null;
  }

  const mediaPayload = await fetchProductMediaPayloadForBackend(
    backend,
    product.id,
  );

  return {
    product: product as ProductRow,
    images: mediaPayload.images,
    optionValues: mediaPayload.optionValues,
  };
}

export async function updateProductDetailsForOwner(
  productId: string,
  rawInput: unknown,
): Promise<{ product: ProductRow; previousSlug: string }> {
  await getCatalogueAdminContext();

  if (!isValidUuid(productId)) {
    throw new Error("Invalid or missing product ID.");
  }

  const input = validateProductDetailsInput(rawInput);
  const backend = createOrderBackendClient();
  const now = new Date().toISOString();

  const { data: existingProduct, error: existingError } = await backend
    .from("products")
    .select("id, product_code, slug, canonical_path")
    .eq("id", productId)
    .maybeSingle();

  if (existingError || !existingProduct) {
    throw new Error(
      `Product not found: ${existingError?.message || productId}`,
    );
  }

  const canonicalPath = `/products/${input.slug}/`;
  const seoTitleLength = input.seo_title.length;
  const metaDescriptionLength = input.meta_description.length;

  const updatePayload = {
    name: input.name,
    h1: input.h1,
    slug: input.slug,
    canonical_path: canonicalPath,
    subcategory_collection: input.subcategory_collection,
    short_description: input.short_description,
    full_description: input.full_description,
    key_features: input.key_features,
    confirmed_specs: input.confirmed_specs,
    dimensions: input.dimensions,
    ...(input.content_blocks !== undefined
      ? { content_blocks: input.content_blocks }
      : {}),
    seo_title: input.seo_title,
    seo_title_length: seoTitleLength,
    meta_description: input.meta_description,
    meta_description_length: metaDescriptionLength,
    primary_keyword: input.primary_keyword,
    secondary_keywords: input.secondary_keywords,
    og_title: input.og_title,
    og_description: input.og_description,
    robots_directive: input.robots_directive,
    internal_link_targets: input.internal_link_targets,
    faq_prompts: input.faq_prompts,
    technical_notes: input.technical_notes,
    availability: input.availability,
    cod_eligible: input.cod_eligible,
    updated_at: now,
  };

  let { data: updatedProduct, error: updateError } = await backend
    .from("products")
    .update(updatePayload)
    .eq("id", productId)
    .select(EDITOR_PRODUCT_COLUMNS)
    .maybeSingle();

  if (
    updateError &&
    (updateError.code === "42703" || updateError.code === "PGRST204") &&
    updateError.message.toLowerCase().includes("content_blocks")
  ) {
    if (input.content_blocks !== undefined) {
      throw new Error(
        "Product custom sections require applying the pending content_blocks database migration first.",
      );
    }

    const legacyRetry = await backend
      .from("products")
      .update(updatePayload)
      .eq("id", productId)
      .select(EDITOR_PRODUCT_COLUMNS_LEGACY_SEO)
      .maybeSingle();
    updatedProduct = legacyRetry.data
      ? ({
          ...legacyRetry.data,
          content_blocks: null,
        } as typeof updatedProduct)
      : null;
    updateError = legacyRetry.error;
  }

  if (updateError) {
    if (
      updateError.code === "23505" ||
      updateError.message.toLowerCase().includes("products_slug_key") ||
      updateError.message.toLowerCase().includes("duplicate key")
    ) {
      throw new Error(
        `Slug already in use: "${input.slug}" belongs to another product.`,
      );
    }
    throw new Error(`Failed to update product details: ${updateError.message}`);
  }

  if (!updatedProduct) {
    throw new Error(`Product not found: ${productId}`);
  }

  return {
    product: updatedProduct as ProductRow,
    previousSlug: existingProduct.slug,
  };
}
