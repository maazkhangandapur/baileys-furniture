import "server-only";

import { getCatalogueAdminContext } from "@/lib/admin/catalogue.server";
import {
  allocateCatalogueCodeSequence,
  formatNextCatalogueCode,
  SET_SIZE_TIER_PRESETS,
  SIZE_TIER_PRESETS,
  validateCreateProductInput,
  validateProductConfigurationStructureInput,
  type EditorBedAddonInput,
  type EditorFixedComponentInput,
  type EditorMaterialAdjustmentInput,
  type EditorOptionGroupInput,
  type EditorPriceTierInput,
  type EditorWardrobeAddonInput,
} from "@/lib/admin/product-create-contract";
import { createOrderBackendClient } from "@/lib/orders/database.server";
import {
  buildProductConfiguration,
  ProductPricingError,
} from "@/lib/pricing/engine";
import { isSharedBedAddonApplicableToProduct } from "@/lib/pricing/shared-addon-applicability";
import type {
  BedAddonRow,
  CategoryPageLevel,
  CatalogueSection,
  FixedComponentRow,
  MaterialPriceAdjustmentRow,
  OptionKind,
  ProductCategoryRow,
  ProductOptionRow,
  ProductOptionValueRow,
  ProductPriceRow,
  ProductRelationRole,
  ProductRow,
  WardrobeAddonRow,
} from "@/types/database";

const DEFAULT_IMPLEMENTATION_RULE =
  "Variant/add-on selections stay on one canonical PDP and must not create indexable combination URLs.";

export type AdminCategoryChoice = {
  id: string;
  section: CatalogueSection;
  page_level: CategoryPageLevel;
  label: string;
  url_path: string;
  parent_id: string | null;
};

export type AdminCompanionProductChoice = {
  id: string;
  product_code: string;
  name: string;
};

export type AdminProductConfigurationEditorData = {
  pricing_basis: ProductRow["pricing_basis"];
  optionGroups: EditorOptionGroupInput[];
  priceTiers: EditorPriceTierInput[];
  bedAddons: EditorBedAddonInput[];
  materialAdjustments: EditorMaterialAdjustmentInput[];
  wardrobeAddons: EditorWardrobeAddonInput[];
  fixedComponents: EditorFixedComponentInput[];
};

async function fetchExistingCodes(
  backend: ReturnType<typeof createOrderBackendClient>,
  table:
    | "products"
    | "product_categories"
    | "product_options"
    | "product_prices"
    | "material_price_adjustments"
    | "bed_addons"
    | "wardrobe_addons"
    | "fixed_components",
  column: string,
): Promise<string[]> {
  const { data, error } = await backend.from(table).select(column).limit(5000);
  if (error) {
    throw new Error(`Failed to load ${table} codes: ${error.message}`);
  }
  return ((data ?? []) as unknown as Array<Record<string, unknown>>)
    .map((row) => (typeof row[column] === "string" ? row[column] : ""))
    .filter(Boolean);
}

export async function listCategoriesAndCompanionsForAdmin(): Promise<{
  categories: AdminCategoryChoice[];
  companions: AdminCompanionProductChoice[];
}> {
  await getCatalogueAdminContext();
  const backend = createOrderBackendClient();

  const [catRes, prodRes] = await Promise.all([
    backend
      .from("categories")
      .select("id, section, page_level, label, url_path, parent_id")
      .eq("route_status", "ACTIVE")
      .order("section", { ascending: true })
      .order("url_path", { ascending: true }),
    backend
      .from("products")
      .select("id, product_code, name")
      .order("name", { ascending: true }),
  ]);

  if (catRes.error) {
    throw new Error(`Categories could not be loaded: ${catRes.error.message}`);
  }
  if (prodRes.error) {
    throw new Error(`Products could not be loaded: ${prodRes.error.message}`);
  }

  return {
    categories: (catRes.data as AdminCategoryChoice[]) ?? [],
    companions: (prodRes.data as AdminCompanionProductChoice[]) ?? [],
  };
}

export async function getProductConfigurationForEditor(
  productId: string,
): Promise<AdminProductConfigurationEditorData> {
  await getCatalogueAdminContext();
  const backend = createOrderBackendClient();

  const [
    productRes,
    optionsRes,
    pricesRes,
    bedAddonsRes,
    materialsRes,
    wardrobeRes,
    fixedRes,
  ] = await Promise.all([
    backend
      .from("products")
      .select("id, pricing_basis")
      .eq("id", productId)
      .maybeSingle(),
    backend
      .from("product_options")
      .select("id, option_kind, group_name, display_order")
      .eq("product_id", productId)
      .order("display_order", { ascending: true }),
    backend
      .from("product_prices")
      .select("id, price_key, price_label, price_pence")
      .eq("product_id", productId)
      .order("price_pence", { ascending: true }),
    backend
      .from("bed_addons")
      .select("id, addon_group, option_name, option_detail, size, price_pence")
      .eq("target_product_id", productId)
      .order("addon_group", { ascending: true })
      .order("option_name", { ascending: true }),
    backend
      .from("material_price_adjustments")
      .select("id, material, size, adjustment_pence")
      .eq("product_id", productId)
      .order("material", { ascending: true })
      .order("size", { ascending: true }),
    backend
      .from("wardrobe_addons")
      .select("id, addon_product_id, addon_item, addon_price_pence")
      .eq("complete_set_product_id", productId)
      .order("addon_item", { ascending: true }),
    backend
      .from("fixed_components")
      .select("id, component")
      .eq("product_id", productId)
      .order("fixed_component_code", { ascending: true }),
  ]);

  if (productRes.error || !productRes.data) {
    throw new Error(`Product not found: ${productId}`);
  }

  const rawOptions = (optionsRes.data ?? []).filter(
    (g) => g.option_kind !== "NONE" && g.group_name !== null,
  );
  const groupIds = rawOptions.map((g) => g.id);
  let valuesData: ProductOptionValueRow[] = [];
  if (groupIds.length > 0) {
    const valRes = await backend
      .from("product_option_values")
      .select("id, option_group_id, value_key, label, display_order, is_active")
      .in("option_group_id", groupIds)
      .order("display_order", { ascending: true });
    if (valRes.error) {
      throw new Error(
        `Failed to load option values: ${valRes.error.message}`,
      );
    }
    valuesData = (valRes.data as ProductOptionValueRow[]) ?? [];
  }

  const valuesByGroup = new Map<string, ProductOptionValueRow[]>();
  for (const val of valuesData) {
    const list = valuesByGroup.get(val.option_group_id) ?? [];
    list.push(val);
    valuesByGroup.set(val.option_group_id, list);
  }

  const optionGroups: EditorOptionGroupInput[] = rawOptions.map((g) => ({
    id: g.id,
    option_kind: g.option_kind as Exclude<OptionKind, "NONE">,
    group_name: g.group_name as string,
    values: (valuesByGroup.get(g.id) ?? []).map((v) => ({
      id: v.id,
      value_key: v.value_key,
      label: v.label,
      is_active: v.is_active,
    })),
  }));

  return {
    pricing_basis: productRes.data.pricing_basis,
    optionGroups,
    priceTiers: (pricesRes.data ?? []).map((p) => ({
      id: p.id,
      price_key: p.price_key,
      price_label: p.price_label,
      price_pence: p.price_pence,
    })),
    bedAddons: (bedAddonsRes.data ?? []).map((b) => ({
      id: b.id,
      addon_group: b.addon_group,
      option_name: b.option_name,
      option_detail: b.option_detail,
      size: b.size,
      price_pence: b.price_pence,
    })),
    materialAdjustments: (materialsRes.data ?? []).map((m) => ({
      id: m.id,
      material: m.material,
      size: m.size,
      adjustment_pence: m.adjustment_pence,
    })),
    wardrobeAddons: (wardrobeRes.data ?? []).map((w) => ({
      id: w.id,
      addon_product_id: w.addon_product_id,
      addon_item: w.addon_item,
      addon_price_pence: w.addon_price_pence,
    })),
    fixedComponents: (fixedRes.data ?? []).map((fc) => ({
      id: fc.id,
      component: fc.component,
    })),
  };
}

async function assertEngineConfigurationIntegrity(
  backend: ReturnType<typeof createOrderBackendClient>,
  product: ProductRow,
): Promise<void> {
  const [
    optionsRes,
    valuesCheckRes,
    pricesRes,
    materialsRes,
    bedAddonsRes,
    wardrobeRes,
    fixedRes,
  ] = await Promise.all([
    backend
      .from("product_options")
      .select("*")
      .eq("product_id", product.id)
      .order("display_order", { ascending: true }),
    backend
      .from("product_options")
      .select("id")
      .eq("product_id", product.id),
    backend.from("product_prices").select("*").eq("product_id", product.id),
    backend
      .from("material_price_adjustments")
      .select("*")
      .eq("product_id", product.id),
    backend
      .from("bed_addons")
      .select("*")
      .or(`target_product_id.eq.${product.id},target_product_id.is.null`),
    backend
      .from("wardrobe_addons")
      .select("*")
      .eq("complete_set_product_id", product.id),
    backend.from("fixed_components").select("*").eq("product_id", product.id),
  ]);

  const groupIds = (valuesCheckRes.data ?? []).map((g) => g.id);
  let activeValues: ProductOptionValueRow[] = [];
  if (groupIds.length > 0) {
    const valRes = await backend
      .from("product_option_values")
      .select("*")
      .in("option_group_id", groupIds)
      .eq("is_active", true)
      .order("display_order", { ascending: true });
    activeValues = (valRes.data as ProductOptionValueRow[]) ?? [];
  }

  const valuesByGroup = new Map<string, ProductOptionValueRow[]>();
  for (const val of activeValues) {
    const list = valuesByGroup.get(val.option_group_id) ?? [];
    list.push(val);
    valuesByGroup.set(val.option_group_id, list);
  }

  const options = ((optionsRes.data as ProductOptionRow[]) ?? []).map(
    (group) => ({
      ...group,
      values: valuesByGroup.get(group.id) ?? [],
    }),
  );

  const applicableBedAddons = ((bedAddonsRes.data as BedAddonRow[]) ?? []).filter(
    (addon) =>
      addon.target_product_id === product.id ||
      isSharedBedAddonApplicableToProduct(product.product_code, addon),
  );

  try {
    buildProductConfiguration({
      product,
      images: [],
      primaryImageUrl: null,
      options,
      prices: (pricesRes.data as ProductPriceRow[]) ?? [],
      materialPriceAdjustments:
        (materialsRes.data as MaterialPriceAdjustmentRow[]) ?? [],
      applicableBedAddons,
      wardrobeAddons: (wardrobeRes.data as WardrobeAddonRow[]) ?? [],
      fixedComponents: (fixedRes.data as FixedComponentRow[]) ?? [],
    });
  } catch (err) {
    if (err instanceof ProductPricingError) {
      throw new Error(`Product configuration validation failed: ${err.message}`);
    }
    throw err;
  }
}

export async function createProductForOwner(rawInput: unknown): Promise<{
  product: ProductRow;
  categoryPaths: string[];
}> {
  await getCatalogueAdminContext();

  const input = validateCreateProductInput(rawInput);
  const backend = createOrderBackendClient();

  const requestedCategoryIds = [
    input.primary_category_id,
    ...input.extra_category_ids,
  ];

  const [catRes, sectionCatRes] = await Promise.all([
    backend
      .from("categories")
      .select("id, section, page_level, url_path, route_status")
      .in("id", requestedCategoryIds)
      .eq("route_status", "ACTIVE"),
    backend
      .from("categories")
      .select("id, section, page_level, url_path, route_status")
      .eq("section", input.section)
      .eq("page_level", "Main Category")
      .eq("route_status", "ACTIVE")
      .maybeSingle(),
  ]);

  if (catRes.error) {
    throw new Error(`Failed to verify categories: ${catRes.error.message}`);
  }

  const matchedCats = catRes.data ?? [];
  const catById = new Map(matchedCats.map((c) => [c.id, c]));
  if (!catById.has(input.primary_category_id)) {
    throw new Error("Primary category was not found or is not active.");
  }

  for (const extraId of input.extra_category_ids) {
    if (!catById.has(extraId)) {
      throw new Error(
        "Invalid secondary category selection: one or more categories do not exist or are inactive.",
      );
    }
  }

  // Insert public.products with retry if sequential BF-P### hits a 23505 race
  let createdProduct: ProductRow | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const existingProductCodes = await fetchExistingCodes(
      backend,
      "products",
      "product_code",
    );
    const productCode = formatNextCatalogueCode("BF-P", 3, existingProductCodes);

    const { data, error } = await backend
      .from("products")
      .insert({
        product_code: productCode,
        section: input.section,
        subcategory_collection: input.subcategory_collection,
        name: input.name,
        slug: input.slug,
        canonical_path: input.canonical_path,
        primary_category_id: input.primary_category_id,
        h1: input.h1,
        primary_keyword: input.primary_keyword,
        secondary_keywords: "",
        seo_title: input.seo_title,
        seo_title_length: input.seo_title.length,
        meta_description: input.meta_description,
        meta_description_length: input.meta_description.length,
        short_description: input.short_description,
        full_description: input.full_description,
        key_features: "",
        confirmed_specs: "",
        dimensions: input.dimensions,
        og_title: null,
        og_description: null,
        robots_directive: input.robots_directive,
        internal_link_targets: "",
        faq_prompts: "",
        technical_notes: null,
        seo_status: "Draft v1",
        pricing_basis: input.pricing_basis,
        from_price_pence: input.from_price_pence,
        pricing_source_product_name: input.name,
        seo_qa_status: "OK",
        import_ready: true,
        availability: input.availability,
        cod_eligible: input.cod_eligible,
      })
      .select("*")
      .single();

    if (!error && data) {
      createdProduct = data as ProductRow;
      break;
    }

    const msg = (error?.message ?? "").toLowerCase();
    if (
      error?.code === "23505" &&
      (msg.includes("products_slug_key") ||
        msg.includes("products_canonical_path_key"))
    ) {
      throw new Error(
        `Slug already in use: "${input.slug}" belongs to another product.`,
      );
    }

    if (error?.code === "23505" && msg.includes("products_product_code_key")) {
      continue;
    }

    throw new Error(
      `Failed to create product: ${error?.message || "Unknown insert error"}`,
    );
  }

  if (!createdProduct) {
    throw new Error("Failed to allocate unique product code after retries.");
  }

  const categoryPaths: string[] = [];

  try {
    // 1. Insert product_categories links (PRIMARY_CATEGORY + ancestor SECTION + extra collections)
    const existingRelationCodes = await fetchExistingCodes(
      backend,
      "product_categories",
      "relation_code",
    );

    const categoryLinks: Array<{
      category_id: string;
      relation_role: ProductRelationRole;
      url_path: string;
    }> = [
      {
        category_id: input.primary_category_id,
        relation_role: "PRIMARY_CATEGORY",
        url_path: catById.get(input.primary_category_id)!.url_path,
      },
    ];

    const sectionCat = sectionCatRes.data;
    if (sectionCat && sectionCat.id !== input.primary_category_id) {
      categoryLinks.push({
        category_id: sectionCat.id,
        relation_role: "SECTION",
        url_path: sectionCat.url_path,
      });
    }

    for (const extraId of input.extra_category_ids) {
      if (sectionCat && extraId === sectionCat.id) continue;
      const cat = catById.get(extraId);
      if (!cat) continue;
      categoryLinks.push({
        category_id: extraId,
        relation_role: "TYPE_COLLECTION",
        url_path: cat.url_path,
      });
    }

    const relationCodes = allocateCatalogueCodeSequence(
      "BF-PC",
      4,
      existingRelationCodes,
      categoryLinks.length,
    );

    const pcInsertRows = categoryLinks.map((link, idx) => ({
      relation_code: relationCodes[idx],
      product_id: createdProduct.id,
      category_id: link.category_id,
      relation_role: link.relation_role,
      show_in_listing: true,
      launch_active: true,
      notes: null,
    }));

    const { error: pcError } = await backend
      .from("product_categories")
      .insert(pcInsertRows);
    if (pcError) {
      throw new Error(`Failed to link product categories: ${pcError.message}`);
    }

    for (const link of categoryLinks) {
      if (!categoryPaths.includes(link.url_path)) {
        categoryPaths.push(link.url_path);
      }
    }

    // 2. Insert product_prices rows
    const existingPriceCodes = await fetchExistingCodes(
      backend,
      "product_prices",
      "price_code",
    );
    const priceCodes = allocateCatalogueCodeSequence(
      "BF-PR",
      4,
      existingPriceCodes,
      input.initialPrices.length,
    );
    const priceRows = input.initialPrices.map((tier, idx) => ({
      price_code: priceCodes[idx],
      product_id: createdProduct.id,
      pricing_basis: input.pricing_basis,
      price_key: tier.price_key,
      price_label: tier.price_label,
      price_pence: tier.price_pence,
      from_price_pence: input.from_price_pence,
      currency_code: "GBP" as const,
    }));

    const { error: prError } = await backend
      .from("product_prices")
      .insert(priceRows);
    if (prError) {
      throw new Error(`Failed to create initial prices: ${prError.message}`);
    }

    // 3. Insert default product_options + product_option_values matching pricing_basis
    const existingGroupCodes = await fetchExistingCodes(
      backend,
      "product_options",
      "option_group_code",
    );
    const optionGroupCode = formatNextCatalogueCode(
      "BF-OG",
      4,
      existingGroupCodes,
    );

    if (input.pricing_basis === "Base price") {
      const { error: poError } = await backend.from("product_options").insert({
        option_group_code: optionGroupCode,
        product_id: createdProduct.id,
        product_model: "Simple product",
        option_kind: "NONE",
        group_name: null,
        // Migration 202610110002 enforces display_order = 0 for option_kind = 'NONE'.
        display_order: 0,
        creates_separate_url: false,
        raw_configuration_source: null,
        implementation_rule: DEFAULT_IMPLEMENTATION_RULE,
      });
      if (poError) {
        throw new Error(`Failed to create option baseline: ${poError.message}`);
      }
    } else {
      const groupName =
        input.pricing_basis === "Size-based" ? "Size" : "Chair Count";
      const presets =
        input.pricing_basis === "Size-based"
          ? SIZE_TIER_PRESETS
          : SET_SIZE_TIER_PRESETS;

      const { data: createdGroup, error: poError } = await backend
        .from("product_options")
        .insert({
          option_group_code: optionGroupCode,
          product_id: createdProduct.id,
          product_model: "Variants only",
          option_kind: "VARIANT",
          group_name: groupName,
          display_order: 1,
          creates_separate_url: false,
          raw_configuration_source: null,
          implementation_rule: DEFAULT_IMPLEMENTATION_RULE,
        })
        .select("id")
        .single();

      if (poError || !createdGroup) {
        throw new Error(
          `Failed to create ${groupName} option group: ${poError?.message || "Insert failed"}`,
        );
      }

      const selectedKeys = new Set(
        input.initialPrices.map((tier) => tier.price_key),
      );
      const matchingPresets = presets.filter((p) =>
        selectedKeys.has(p.priceKey),
      );

      const valueRows = matchingPresets.map((preset, idx) => ({
        option_group_id: createdGroup.id,
        value_key: preset.optionValueKey,
        label: preset.optionLabel,
        display_order: idx + 1,
        is_active: true,
      }));

      const { error: valError } = await backend
        .from("product_option_values")
        .insert(valueRows);
      if (valError) {
        throw new Error(
          `Failed to create ${groupName} option values: ${valError.message}`,
        );
      }
    }

    // 4. Verify compatibility with pricing engine
    await assertEngineConfigurationIntegrity(backend, createdProduct);
  } catch (err) {
    // Roll back partial product row (cascades categories, options, prices)
    await backend.from("products").delete().eq("id", createdProduct.id);
    throw err;
  }

  return {
    product: createdProduct,
    categoryPaths,
  };
}

export async function saveProductConfigurationStructureForOwner(
  productId: string,
  rawInput: unknown,
): Promise<{
  product: ProductRow;
  categoryPaths: string[];
}> {
  await getCatalogueAdminContext();

  const input = validateProductConfigurationStructureInput(productId, rawInput);
  const backend = createOrderBackendClient();
  const now = new Date().toISOString();

  const { data: existingProduct, error: prodError } = await backend
    .from("products")
    .select("*")
    .eq("id", productId)
    .maybeSingle();

  if (prodError || !existingProduct) {
    throw new Error(`Product not found: ${productId}`);
  }

  // Verify any wardrobe companion products actually exist
  if (input.wardrobeAddons.length > 0) {
    const companionIds = input.wardrobeAddons.map((w) => w.addon_product_id);
    const { data: compRows, error: compErr } = await backend
      .from("products")
      .select("id")
      .in("id", companionIds);
    if (compErr || (compRows?.length ?? 0) !== companionIds.length) {
      throw new Error("One or more wardrobe companion products do not exist.");
    }
  }

  // 1. Update products pricing_basis & from_price_pence
  const { data: updatedProduct, error: updateProdErr } = await backend
    .from("products")
    .update({
      pricing_basis: input.pricing_basis,
      from_price_pence: input.from_price_pence,
      updated_at: now,
    })
    .eq("id", productId)
    .select("*")
    .single();

  if (updateProdErr || !updatedProduct) {
    throw new Error(
      `Failed to update product pricing basis: ${updateProdErr?.message || "Update failed"}`,
    );
  }

  // 2. Reconcile product_options & product_option_values preserving existing IDs
  const { data: existingGroups, error: groupsFetchErr } = await backend
    .from("product_options")
    .select("id, option_kind, group_name, display_order")
    .eq("product_id", productId);
  if (groupsFetchErr) {
    throw new Error(
      `Failed to load option groups: ${groupsFetchErr.message}`,
    );
  }

  const existingGroupIds = (existingGroups ?? []).map((g) => g.id);
  let existingValues: ProductOptionValueRow[] = [];
  if (existingGroupIds.length > 0) {
    const { data: valRows, error: valErr } = await backend
      .from("product_option_values")
      .select("*")
      .in("option_group_id", existingGroupIds);
    if (valErr) {
      throw new Error(`Failed to load option values: ${valErr.message}`);
    }
    existingValues = (valRows as ProductOptionValueRow[]) ?? [];
  }

  const existingGroupById = new Map((existingGroups ?? []).map((g) => [g.id, g]));
  const existingGroupByName = new Map(
    (existingGroups ?? [])
      .filter((g) => g.group_name)
      .map((g) => [(g.group_name as string).toLowerCase(), g]),
  );

  // Match incoming groups to existing DB rows
  const keptGroupIds = new Set<string>();
  const matchedGroups = input.optionGroups.map((group) => {
    const matched =
      (group.id ? existingGroupById.get(group.id) : undefined) ??
      existingGroupByName.get(group.group_name.toLowerCase());
    if (matched) keptGroupIds.add(matched.id);
    return { inputGroup: group, existing: matched ?? null };
  });

  // Delete removed option groups (and NONE placeholder if switching to real groups)
  const groupIdsToDelete = (existingGroups ?? [])
    .filter((g) => !keptGroupIds.has(g.id))
    .map((g) => g.id);
  if (groupIdsToDelete.length > 0) {
    const { error: delGrpErr } = await backend
      .from("product_options")
      .delete()
      .in("id", groupIdsToDelete);
    if (delGrpErr) {
      throw new Error(
        `Failed to delete removed option groups: ${delGrpErr.message}`,
      );
    }
  }

  if (input.optionGroups.length === 0) {
    // Ensure single NONE row exists for Simple product
    const existingNone = (existingGroups ?? []).find(
      (g) => g.option_kind === "NONE",
    );
    if (!existingNone) {
      const allGroupCodes = await fetchExistingCodes(
        backend,
        "product_options",
        "option_group_code",
      );
      const code = formatNextCatalogueCode("BF-OG", 4, allGroupCodes);
      const { error: noneErr } = await backend.from("product_options").insert({
        option_group_code: code,
        product_id: productId,
        product_model: "Simple product",
        option_kind: "NONE",
        group_name: null,
        // Migration 202610110002 enforces display_order = 0 for option_kind = 'NONE'.
        display_order: 0,
        creates_separate_url: false,
        raw_configuration_source: null,
        implementation_rule: DEFAULT_IMPLEMENTATION_RULE,
      });
      if (noneErr) {
        throw new Error(
          `Failed to reset simple product option row: ${noneErr.message}`,
        );
      }
    }
  } else {
    const existingGroupCodes = await fetchExistingCodes(
      backend,
      "product_options",
      "option_group_code",
    );
    const groupsNeedingCode = matchedGroups.filter((m) => !m.existing).length;
    const allocatedGroupCodes = allocateCatalogueCodeSequence(
      "BF-OG",
      4,
      existingGroupCodes,
      groupsNeedingCode,
    );
    let codeCursor = 0;

    for (let gIdx = 0; gIdx < matchedGroups.length; gIdx++) {
      const { inputGroup, existing } = matchedGroups[gIdx];
      let targetGroupId: string;

      if (existing) {
        const { error: upGrpErr } = await backend
          .from("product_options")
          .update({
            product_model: input.product_model,
            option_kind: inputGroup.option_kind,
            group_name: inputGroup.group_name,
            display_order: gIdx + 1,
            creates_separate_url: false,
            updated_at: now,
          })
          .eq("id", existing.id);
        if (upGrpErr) {
          throw new Error(
            `Failed to update option group "${inputGroup.group_name}": ${upGrpErr.message}`,
          );
        }
        targetGroupId = existing.id;
      } else {
        const code = allocatedGroupCodes[codeCursor++];
        const { data: newGroup, error: insGrpErr } = await backend
          .from("product_options")
          .insert({
            option_group_code: code,
            product_id: productId,
            product_model: input.product_model,
            option_kind: inputGroup.option_kind,
            group_name: inputGroup.group_name,
            display_order: gIdx + 1,
            creates_separate_url: false,
            raw_configuration_source: null,
            implementation_rule: DEFAULT_IMPLEMENTATION_RULE,
          })
          .select("id")
          .single();
        if (insGrpErr || !newGroup) {
          throw new Error(
            `Failed to create option group "${inputGroup.group_name}": ${insGrpErr?.message || "Insert failed"}`,
          );
        }
        targetGroupId = newGroup.id;
      }

      // Reconcile values inside targetGroupId preserving existing UUIDs
      const groupExistingValues = existingValues.filter(
        (v) => v.option_group_id === targetGroupId,
      );
      const valById = new Map(groupExistingValues.map((v) => [v.id, v]));
      const valByKey = new Map(
        groupExistingValues.map((v) => [v.value_key, v]),
      );

      const keptValIds = new Set<string>();
      const matchedVals = inputGroup.values.map((v) => {
        const matchedVal =
          (v.id ? valById.get(v.id) : undefined) ?? valByKey.get(v.value_key);
        if (matchedVal) keptValIds.add(matchedVal.id);
        return { inputVal: v, existing: matchedVal ?? null };
      });

      const valIdsToDelete = groupExistingValues
        .filter((v) => !keptValIds.has(v.id))
        .map((v) => v.id);
      if (valIdsToDelete.length > 0) {
        const { error: delValErr } = await backend
          .from("product_option_values")
          .delete()
          .in("id", valIdsToDelete);
        if (delValErr) {
          throw new Error(
            `Failed to delete removed option values: ${delValErr.message}`,
          );
        }
      }

      // Shift surviving values to high display_order first to avoid unique (option_group_id, display_order) collisions
      for (let vIdx = 0; vIdx < matchedVals.length; vIdx++) {
        const existingVal = matchedVals[vIdx].existing;
        if (!existingVal) continue;
        const { error: shiftErr } = await backend
          .from("product_option_values")
          .update({ display_order: 1000 + vIdx })
          .eq("id", existingVal.id);
        if (shiftErr) {
          throw new Error(
            `Failed to reorder option values in "${inputGroup.group_name}": ${shiftErr.message}`,
          );
        }
      }

      for (let vIdx = 0; vIdx < matchedVals.length; vIdx++) {
        const { inputVal, existing: existingVal } = matchedVals[vIdx];
        if (existingVal) {
          const { error: upValErr } = await backend
            .from("product_option_values")
            .update({
              value_key: inputVal.value_key,
              label: inputVal.label,
              display_order: vIdx + 1,
              is_active: inputVal.is_active,
              updated_at: now,
            })
            .eq("id", existingVal.id);
          if (upValErr) {
            throw new Error(
              `Failed to update option value "${inputVal.label}": ${upValErr.message}`,
            );
          }
        } else {
          const { error: insValErr } = await backend
            .from("product_option_values")
            .insert({
              option_group_id: targetGroupId,
              value_key: inputVal.value_key,
              label: inputVal.label,
              display_order: vIdx + 1,
              is_active: inputVal.is_active,
            });
          if (insValErr) {
            throw new Error(
              `Failed to create option value "${inputVal.label}": ${insValErr.message}`,
            );
          }
        }
      }
    }
  }

  // 3. Reconcile product_prices
  const { data: existingPrices, error: prFetchErr } = await backend
    .from("product_prices")
    .select("*")
    .eq("product_id", productId);
  if (prFetchErr) {
    throw new Error(`Failed to load product prices: ${prFetchErr.message}`);
  }

  const priceByKey = new Map(
    (existingPrices ?? []).map((p) => [p.price_key, p]),
  );
  const submittedPriceKeys = new Set(input.priceTiers.map((p) => p.price_key));
  const pricesToDelete = (existingPrices ?? [])
    .filter((p) => !submittedPriceKeys.has(p.price_key))
    .map((p) => p.id);
  if (pricesToDelete.length > 0) {
    const { error: delPrErr } = await backend
      .from("product_prices")
      .delete()
      .in("id", pricesToDelete);
    if (delPrErr) {
      throw new Error(`Failed to delete removed price tiers: ${delPrErr.message}`);
    }
  }

  const newPriceCount = input.priceTiers.filter(
    (t) => !priceByKey.has(t.price_key),
  ).length;
  const allocatedPriceCodes =
    newPriceCount > 0
      ? allocateCatalogueCodeSequence(
          "BF-PR",
          4,
          await fetchExistingCodes(backend, "product_prices", "price_code"),
          newPriceCount,
        )
      : [];
  let priceCodeCursor = 0;

  for (const tier of input.priceTiers) {
    const existingPrice = priceByKey.get(tier.price_key);
    if (existingPrice) {
      const { error: upPrErr } = await backend
        .from("product_prices")
        .update({
          pricing_basis: input.pricing_basis,
          price_label: tier.price_label,
          price_pence: tier.price_pence,
          from_price_pence: input.from_price_pence,
          updated_at: now,
        })
        .eq("id", existingPrice.id);
      if (upPrErr) {
        throw new Error(`Failed to update price tier: ${upPrErr.message}`);
      }
    } else {
      const code = allocatedPriceCodes[priceCodeCursor++];
      const { error: insPrErr } = await backend
        .from("product_prices")
        .insert({
          price_code: code,
          product_id: productId,
          pricing_basis: input.pricing_basis,
          price_key: tier.price_key,
          price_label: tier.price_label,
          price_pence: tier.price_pence,
          from_price_pence: input.from_price_pence,
          currency_code: "GBP",
        });
      if (insPrErr) {
        throw new Error(`Failed to create price tier: ${insPrErr.message}`);
      }
    }
  }

  // 4. Reconcile material_price_adjustments
  const { data: existingMaterials, error: matFetchErr } = await backend
    .from("material_price_adjustments")
    .select("*")
    .eq("product_id", productId);
  if (matFetchErr) {
    throw new Error(
      `Failed to load material adjustments: ${matFetchErr.message}`,
    );
  }

  const matByPair = new Map(
    (existingMaterials ?? []).map((m) => [`${m.material}__${m.size}`, m]),
  );
  const submittedMatPairs = new Set(
    input.materialAdjustments.map((m) => `${m.material}__${m.size}`),
  );
  const matsToDelete = (existingMaterials ?? [])
    .filter((m) => !submittedMatPairs.has(`${m.material}__${m.size}`))
    .map((m) => m.id);
  if (matsToDelete.length > 0) {
    const { error: delMatErr } = await backend
      .from("material_price_adjustments")
      .delete()
      .in("id", matsToDelete);
    if (delMatErr) {
      throw new Error(
        `Failed to delete removed material adjustments: ${delMatErr.message}`,
      );
    }
  }

  const newMatCount = input.materialAdjustments.filter(
    (m) => !matByPair.has(`${m.material}__${m.size}`),
  ).length;
  const allocatedMatCodes =
    newMatCount > 0
      ? allocateCatalogueCodeSequence(
          "BF-MA",
          4,
          await fetchExistingCodes(
            backend,
            "material_price_adjustments",
            "adjustment_code",
          ),
          newMatCount,
        )
      : [];
  let matCodeCursor = 0;

  for (const mat of input.materialAdjustments) {
    const existingMat = matByPair.get(`${mat.material}__${mat.size}`);
    if (existingMat) {
      const { error: upMatErr } = await backend
        .from("material_price_adjustments")
        .update({ adjustment_pence: mat.adjustment_pence, updated_at: now })
        .eq("id", existingMat.id);
      if (upMatErr) {
        throw new Error(
          `Failed to update material adjustment: ${upMatErr.message}`,
        );
      }
    } else {
      const code = allocatedMatCodes[matCodeCursor++];
      const { error: insMatErr } = await backend
        .from("material_price_adjustments")
        .insert({
          adjustment_code: code,
          product_id: productId,
          material: mat.material,
          size: mat.size,
          adjustment_pence: mat.adjustment_pence,
          currency_code: "GBP",
          notes: "Configured via admin product builder",
        });
      if (insMatErr) {
        throw new Error(
          `Failed to create material adjustment: ${insMatErr.message}`,
        );
      }
    }
  }

  // 5. Reconcile targeted bed_addons (scoped strictly to target_product_id = productId)
  const { data: existingBedAddons, error: bedFetchErr } = await backend
    .from("bed_addons")
    .select("*")
    .eq("target_product_id", productId);
  if (bedFetchErr) {
    throw new Error(`Failed to load bed add-ons: ${bedFetchErr.message}`);
  }

  const bedById = new Map((existingBedAddons ?? []).map((b) => [b.id, b]));
  const keptBedIds = new Set(
    input.bedAddons
      .map((b) => b.id)
      .filter((id): id is string => Boolean(id && bedById.has(id))),
  );
  const bedsToDelete = (existingBedAddons ?? [])
    .filter((b) => !keptBedIds.has(b.id))
    .map((b) => b.id);
  if (bedsToDelete.length > 0) {
    const { error: delBedErr } = await backend
      .from("bed_addons")
      .delete()
      .in("id", bedsToDelete);
    if (delBedErr) {
      throw new Error(`Failed to delete bed add-ons: ${delBedErr.message}`);
    }
  }

  const newBedCount = input.bedAddons.filter(
    (b) => !b.id || !bedById.has(b.id),
  ).length;
  const allocatedBedCodes =
    newBedCount > 0
      ? allocateCatalogueCodeSequence(
          "BF-BA",
          4,
          await fetchExistingCodes(backend, "bed_addons", "addon_price_code"),
          newBedCount,
        )
      : [];
  let bedCodeCursor = 0;

  for (const addon of input.bedAddons) {
    if (addon.id && bedById.has(addon.id)) {
      const { error: upBedErr } = await backend
        .from("bed_addons")
        .update({
          addon_group: addon.addon_group,
          option_name: addon.option_name,
          option_detail: addon.option_detail,
          size: addon.size,
          price_pence: addon.price_pence,
          updated_at: now,
        })
        .eq("id", addon.id)
        .eq("target_product_id", productId);
      if (upBedErr) {
        throw new Error(`Failed to update bed add-on: ${upBedErr.message}`);
      }
    } else {
      const code = allocatedBedCodes[bedCodeCursor++];
      const { error: insBedErr } = await backend.from("bed_addons").insert({
        addon_price_code: code,
        addon_group: addon.addon_group,
        target_product_id: productId,
        linked_product_id: null,
        option_name: addon.option_name,
        option_detail: addon.option_detail,
        size: addon.size,
        price_pence: addon.price_pence,
        currency_code: "GBP",
        notes: null,
      });
      if (insBedErr) {
        throw new Error(`Failed to create bed add-on: ${insBedErr.message}`);
      }
    }
  }

  // 6. Reconcile wardrobe_addons
  const { data: existingWardrobes, error: wardFetchErr } = await backend
    .from("wardrobe_addons")
    .select("*")
    .eq("complete_set_product_id", productId);
  if (wardFetchErr) {
    throw new Error(
      `Failed to load wardrobe add-ons: ${wardFetchErr.message}`,
    );
  }

  const wardByCompanion = new Map(
    (existingWardrobes ?? []).map((w) => [w.addon_product_id, w]),
  );
  const submittedCompanions = new Set(
    input.wardrobeAddons.map((w) => w.addon_product_id),
  );
  const wardsToDelete = (existingWardrobes ?? [])
    .filter((w) => !submittedCompanions.has(w.addon_product_id))
    .map((w) => w.id);
  if (wardsToDelete.length > 0) {
    const { error: delWardErr } = await backend
      .from("wardrobe_addons")
      .delete()
      .in("id", wardsToDelete);
    if (delWardErr) {
      throw new Error(
        `Failed to delete wardrobe add-ons: ${delWardErr.message}`,
      );
    }
  }

  const newWardCount = input.wardrobeAddons.filter(
    (w) => !wardByCompanion.has(w.addon_product_id),
  ).length;
  const allocatedWardCodes =
    newWardCount > 0
      ? allocateCatalogueCodeSequence(
          "BF-WA",
          4,
          await fetchExistingCodes(
            backend,
            "wardrobe_addons",
            "wardrobe_addon_code",
          ),
          newWardCount,
        )
      : [];
  let wardCodeCursor = 0;

  for (const wAddon of input.wardrobeAddons) {
    const existingWard = wardByCompanion.get(wAddon.addon_product_id);
    if (existingWard) {
      const { error: upWardErr } = await backend
        .from("wardrobe_addons")
        .update({
          addon_item: wAddon.addon_item,
          addon_price_pence: wAddon.addon_price_pence,
          updated_at: now,
        })
        .eq("id", existingWard.id);
      if (upWardErr) {
        throw new Error(
          `Failed to update wardrobe add-on: ${upWardErr.message}`,
        );
      }
    } else {
      const code = allocatedWardCodes[wardCodeCursor++];
      const { error: insWardErr } = await backend
        .from("wardrobe_addons")
        .insert({
          wardrobe_addon_code: code,
          collection: existingProduct.section,
          complete_set_product_id: productId,
          addon_product_id: wAddon.addon_product_id,
          addon_item: wAddon.addon_item,
          addon_price_pence: wAddon.addon_price_pence,
          currency_code: "GBP",
          quantity_rule: "Per item",
          finish_rule: "Matches set finish",
        });
      if (insWardErr) {
        throw new Error(
          `Failed to create wardrobe add-on: ${insWardErr.message}`,
        );
      }
    }
  }

  // 7. Reconcile fixed_components
  const { data: existingFixed, error: fixedFetchErr } = await backend
    .from("fixed_components")
    .select("*")
    .eq("product_id", productId);
  if (fixedFetchErr) {
    throw new Error(
      `Failed to load fixed components: ${fixedFetchErr.message}`,
    );
  }

  const fixedByText = new Map(
    (existingFixed ?? []).map((fc) => [fc.component.toLowerCase(), fc]),
  );
  const submittedComponents = new Set(
    input.fixedComponents.map((fc) => fc.component.toLowerCase()),
  );
  const fixedToDelete = (existingFixed ?? [])
    .filter((fc) => !submittedComponents.has(fc.component.toLowerCase()))
    .map((fc) => fc.id);
  if (fixedToDelete.length > 0) {
    const { error: delFixedErr } = await backend
      .from("fixed_components")
      .delete()
      .in("id", fixedToDelete);
    if (delFixedErr) {
      throw new Error(
        `Failed to delete included components: ${delFixedErr.message}`,
      );
    }
  }

  const newFixed = input.fixedComponents.filter(
    (fc) => !fixedByText.has(fc.component.toLowerCase()),
  );
  if (newFixed.length > 0) {
    const allocatedFixedCodes = allocateCatalogueCodeSequence(
      "BF-FC",
      4,
      await fetchExistingCodes(
        backend,
        "fixed_components",
        "fixed_component_code",
      ),
      newFixed.length,
    );
    const insFixedRows = newFixed.map((fc, idx) => ({
      fixed_component_code: allocatedFixedCodes[idx],
      product_id: productId,
      component: fc.component,
    }));
    const { error: insFixedErr } = await backend
      .from("fixed_components")
      .insert(insFixedRows);
    if (insFixedErr) {
      throw new Error(
        `Failed to create included components: ${insFixedErr.message}`,
      );
    }
  }

  // 8. Verify configuration against pricing engine invariants
  await assertEngineConfigurationIntegrity(
    backend,
    updatedProduct as ProductRow,
  );

  const categoryPaths = await fetchProductCategoryPaths(backend, productId);

  return {
    product: updatedProduct as ProductRow,
    categoryPaths,
  };
}

async function fetchProductCategoryPaths(
  backend: ReturnType<typeof createOrderBackendClient>,
  productId: string,
): Promise<string[]> {
  const { data: catLinks } = await backend
    .from("product_categories")
    .select("categories:category_id(url_path)")
    .eq("product_id", productId);

  const categoryPaths: string[] = [];
  for (const row of (catLinks ?? []) as unknown as Array<{
    categories?: { url_path?: string } | Array<{ url_path?: string }> | null;
  }>) {
    const rel = Array.isArray(row.categories)
      ? row.categories[0]?.url_path
      : row.categories?.url_path;
    if (rel && !categoryPaths.includes(rel)) {
      categoryPaths.push(rel);
    }
  }
  return categoryPaths;
}

export async function setProductArchiveStatusForOwner(
  productId: string,
  archived: boolean,
): Promise<{
  product: ProductRow;
  categoryPaths: string[];
  archived: boolean;
}> {
  await getCatalogueAdminContext();

  if (
    typeof productId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      productId.trim(),
    )
  ) {
    throw new Error("Invalid or missing product ID.");
  }
  if (typeof archived !== "boolean") {
    throw new Error("Product archive state must be a boolean.");
  }

  const backend = createOrderBackendClient();
  const trimmedId = productId.trim();

  const { data: existing, error: fetchError } = await backend
    .from("products")
    .select("id")
    .eq("id", trimmedId)
    .maybeSingle();

  if (fetchError || !existing) {
    throw new Error(`Product not found: ${trimmedId}`);
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await backend
    .from("products")
    .update({
      import_ready: !archived,
      robots_directive: archived ? "noindex,follow" : "index,follow",
      updated_at: now,
    })
    .eq("id", trimmedId)
    .select("*")
    .single();

  if (updateError || !updated) {
    throw new Error(
      `Failed to update archive status: ${updateError?.message || "Update failed"}`,
    );
  }

  const categoryPaths = await fetchProductCategoryPaths(backend, trimmedId);

  return {
    product: updated as ProductRow,
    categoryPaths,
    archived,
  };
}

export type { ProductCategoryRow };

