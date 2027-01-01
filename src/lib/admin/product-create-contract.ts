import type {
  BedAddonGroup,
  BedSize,
  CatalogueSection,
  OptionKind,
  PriceKey,
  PricingBasis,
  ProductAvailability,
  ProductModel,
  RobotsDirective,
  UpholsteryMaterial,
} from "@/types/database";

export const CATALOGUE_SECTIONS: readonly CatalogueSection[] = [
  "Beds",
  "Mattresses",
  "Wardrobes",
  "Sofas",
  "Sofa Beds",
  "Dining Tables",
  "Occasional Furniture",
] as const;

export const PRICING_BASES: readonly PricingBasis[] = [
  "Base price",
  "Size-based",
  "Set-size based",
] as const;

export const ALLOWED_BED_SIZES: readonly BedSize[] = [
  "Single",
  "Small Double",
  "Double",
  "King Size",
] as const;

export const ALLOWED_UPHOLSTERY_MATERIALS: readonly UpholsteryMaterial[] = [
  "Crush Velvet",
  "Plush Velvet",
  "Linen Fabric",
  "Linen",
  "Suede",
] as const;

export const BED_ADDON_GROUP_TO_OPTION_NAME: Record<BedAddonGroup, string> = {
  "Standard Mattress Add-on": "Mattress",
  "Divan Storage Upgrade": "Divan Storage",
  "Divan Headboard": "Headboard",
  "Bunk Mattress Package": "Bunk Mattress Package",
  "Luxury Ottoman Storage": "Storage",
};

export const BED_ADDON_GROUPS: readonly BedAddonGroup[] = [
  "Standard Mattress Add-on",
  "Divan Storage Upgrade",
  "Divan Headboard",
  "Bunk Mattress Package",
  "Luxury Ottoman Storage",
] as const;

export type PriceTierPreset = {
  priceKey: PriceKey;
  priceLabel: string;
  optionValueKey: string;
  optionLabel: string;
};

export const SIZE_TIER_PRESETS: readonly PriceTierPreset[] = [
  {
    priceKey: "single",
    priceLabel: "Single",
    optionValueKey: "single",
    optionLabel: "Single",
  },
  {
    priceKey: "small_double",
    priceLabel: "Small Double",
    optionValueKey: "small_double",
    optionLabel: "Small Double",
  },
  {
    priceKey: "double",
    priceLabel: "Double",
    optionValueKey: "double",
    optionLabel: "Double",
  },
  {
    priceKey: "king_size",
    priceLabel: "King Size",
    optionValueKey: "king_size",
    optionLabel: "King Size",
  },
] as const;

export const SET_SIZE_TIER_PRESETS: readonly PriceTierPreset[] = [
  {
    priceKey: "2_seater",
    priceLabel: "2 Seater",
    optionValueKey: "2",
    optionLabel: "2",
  },
  {
    priceKey: "4_seater",
    priceLabel: "4 Seater",
    optionValueKey: "4",
    optionLabel: "4",
  },
  {
    priceKey: "6_seater",
    priceLabel: "6 Seater",
    optionValueKey: "6",
    optionLabel: "6",
  },
] as const;

const ALLOWED_PRICE_KEYS = new Set<PriceKey>([
  "base",
  "single",
  "small_double",
  "double",
  "king_size",
  "2_seater",
  "4_seater",
  "6_seater",
]);

const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const VALUE_KEY_REGEX = /^[a-z0-9]+(_[a-z0-9]+)*$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Generates the next sequential catalogue identifier matching database regex checks
 * (e.g. BF-P200 for 3 digits, BF-PR0402 for 4 digits).
 */
export function formatNextCatalogueCode(
  prefix: string,
  digits: 3 | 4,
  existingCodes: readonly (string | null | undefined)[],
): string {
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escapedPrefix}([0-9]{${digits}})$`);
  let maxNumber = 0;

  for (const raw of existingCodes) {
    if (typeof raw !== "string") continue;
    const match = pattern.exec(raw.trim());
    if (!match) continue;
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > maxNumber) {
      maxNumber = parsed;
    }
  }

  const nextNumber = maxNumber + 1;
  const maxAllowed = 10 ** digits - 1;
  if (nextNumber > maxAllowed) {
    throw new Error(
      `Failed to allocate next ${prefix} code: capacity limit (${maxAllowed}) reached.`,
    );
  }

  return `${prefix}${String(nextNumber).padStart(digits, "0")}`;
}

export function allocateCatalogueCodeSequence(
  prefix: string,
  digits: 3 | 4,
  existingCodes: readonly (string | null | undefined)[],
  count: number,
): string[] {
  const seen = new Set<string>(
    existingCodes.filter((c): c is string => typeof c === "string"),
  );
  const generated: string[] = [];
  for (let i = 0; i < count; i++) {
    const next = formatNextCatalogueCode(prefix, digits, Array.from(seen));
    seen.add(next);
    generated.push(next);
  }
  return generated;
}

/**
 * Converts a display label into a database-safe snake_case value_key matching
 * `engine.ts` (`normalizedKey`) and `^[a-z0-9]+(_[a-z0-9]+)*$`.
 */
export function toSnakeCaseValueKey(label: string): string {
  return label
    .normalize("NFKD")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function slugifyProductName(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function computeBedAddonValueKey(
  optionName: string,
  optionDetail: string | null | undefined,
): string {
  return toSnakeCaseValueKey(
    [optionName, optionDetail].filter((s) => Boolean(s && s.trim())).join(" "),
  );
}

export type InitialPriceTierInput = {
  price_key: PriceKey;
  price_label: string;
  price_pence: number;
};

export type ValidatedCreateProductInput = {
  name: string;
  h1: string;
  slug: string;
  canonical_path: string;
  section: CatalogueSection;
  primary_category_id: string;
  extra_category_ids: string[];
  subcategory_collection: string;
  pricing_basis: PricingBasis;
  from_price_pence: number;
  initialPrices: InitialPriceTierInput[];
  availability: ProductAvailability;
  cod_eligible: boolean;
  short_description: string;
  full_description: string;
  dimensions: string | null;
  seo_title: string;
  meta_description: string;
  primary_keyword: string;
  robots_directive: RobotsDirective;
};

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

function isCatalogueSection(value: unknown): value is CatalogueSection {
  return (
    typeof value === "string" &&
    (CATALOGUE_SECTIONS as readonly string[]).includes(value)
  );
}

function isPricingBasis(value: unknown): value is PricingBasis {
  return (
    typeof value === "string" &&
    (PRICING_BASES as readonly string[]).includes(value)
  );
}

export function getPriceLabelForKey(priceKey: PriceKey): string {
  if (priceKey === "base") return "Base price";
  const fromSize = SIZE_TIER_PRESETS.find((t) => t.priceKey === priceKey);
  if (fromSize) return fromSize.priceLabel;
  const fromSet = SET_SIZE_TIER_PRESETS.find((t) => t.priceKey === priceKey);
  if (fromSet) return fromSet.priceLabel;
  return priceKey;
}

export function validateCreateProductInput(
  rawInput: unknown,
): ValidatedCreateProductInput {
  if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    throw new Error("Product creation payload is invalid.");
  }

  const raw = rawInput as Record<string, unknown>;

  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name || name.length > 200) {
    throw new Error(
      "Product name is required and must be 200 characters or fewer.",
    );
  }

  const rawH1 = typeof raw.h1 === "string" ? raw.h1.trim() : "";
  const h1 = rawH1 || name;
  if (h1.length > 240) {
    throw new Error("Product H1 heading must be 240 characters or fewer.");
  }

  const slug =
    typeof raw.slug === "string" ? raw.slug.trim().toLowerCase() : "";
  if (!slug || slug.length > 160 || !SLUG_REGEX.test(slug)) {
    throw new Error(
      "Slug is invalid: use lowercase letters, numbers, and single hyphens only (e.g. windsor-ottoman-bed).",
    );
  }

  if (!isCatalogueSection(raw.section)) {
    throw new Error("Product section must be one of the 7 catalogue sections.");
  }
  const section = raw.section;

  if (!isUuid(raw.primary_category_id)) {
    throw new Error("Primary category selection is invalid.");
  }
  const primary_category_id = raw.primary_category_id.trim();

  const extraCategorySet = new Set<string>();
  if (Array.isArray(raw.extra_category_ids)) {
    for (const id of raw.extra_category_ids) {
      if (!isUuid(id)) {
        throw new Error("Product category assignment contains an invalid ID.");
      }
      const trimmed = id.trim();
      if (trimmed !== primary_category_id) {
        extraCategorySet.add(trimmed);
      }
    }
  }

  const subcategory_collection =
    typeof raw.subcategory_collection === "string" &&
    raw.subcategory_collection.trim()
      ? raw.subcategory_collection.trim()
      : section;
  if (subcategory_collection.length > 160) {
    throw new Error("Product subcategory label must be 160 characters or fewer.");
  }

  if (!isPricingBasis(raw.pricing_basis)) {
    throw new Error(
      "Pricing basis must be 'Base price', 'Size-based', or 'Set-size based'.",
    );
  }
  const pricing_basis = raw.pricing_basis;

  const rawAvailability =
    typeof raw.availability === "string" ? raw.availability.trim() : "available";
  if (rawAvailability !== "available" && rawAvailability !== "out_of_stock") {
    throw new Error(
      "Availability must be either 'available' or 'out_of_stock'.",
    );
  }

  const cod_eligible =
    raw.cod_eligible === undefined ? false : raw.cod_eligible;
  if (typeof cod_eligible !== "boolean") {
    throw new Error("COD eligibility must be a boolean.");
  }

  const short_description =
    typeof raw.short_description === "string"
      ? raw.short_description.trim().slice(0, 1000)
      : "";
  const full_description =
    typeof raw.full_description === "string"
      ? raw.full_description.trim().slice(0, 20000)
      : "";
  const dimensionsRaw =
    typeof raw.dimensions === "string" ? raw.dimensions.trim() : "";
  const dimensions = dimensionsRaw ? dimensionsRaw.slice(0, 2000) : null;

  const seoTitleRaw =
    typeof raw.seo_title === "string" ? raw.seo_title.trim() : "";
  const seo_title = (seoTitleRaw || `${name} | Baileys Furniture`).slice(
    0,
    300,
  );

  const metaDescRaw =
    typeof raw.meta_description === "string" ? raw.meta_description.trim() : "";
  const meta_description = (
    metaDescRaw ||
    short_description ||
    `Shop ${name} at Baileys Furniture. Handcrafted British furniture with UK delivery.`
  ).slice(0, 500);

  const primaryKwRaw =
    typeof raw.primary_keyword === "string" ? raw.primary_keyword.trim() : "";
  const primary_keyword = (primaryKwRaw || name.toLowerCase()).slice(0, 200);

  const robotsRaw =
    typeof raw.robots_directive === "string"
      ? raw.robots_directive.trim()
      : "index,follow";
  if (robotsRaw !== "index,follow" && robotsRaw !== "noindex,follow") {
    throw new Error(
      "Product robots directive must be 'index,follow' or 'noindex,follow'.",
    );
  }

  const initialPrices: InitialPriceTierInput[] = [];
  if (!Array.isArray(raw.initialPrices) || raw.initialPrices.length === 0) {
    throw new Error("Product pricing requires at least one initial price tier.");
  }

  const seenPriceKeys = new Set<PriceKey>();
  for (const item of raw.initialPrices) {
    if (!item || typeof item !== "object") {
      throw new Error("Product pricing tier entry is invalid.");
    }
    const row = item as Record<string, unknown>;
    const key = row.price_key as PriceKey;
    if (!ALLOWED_PRICE_KEYS.has(key) || seenPriceKeys.has(key)) {
      throw new Error(`Product pricing tier key "${String(key)}" is invalid or duplicated.`);
    }
    const pence =
      typeof row.price_pence === "number"
        ? row.price_pence
        : Number(row.price_pence);
    if (!Number.isSafeInteger(pence) || pence < 0) {
      throw new Error("Price must be a non-negative integer in pence.");
    }
    seenPriceKeys.add(key);
    initialPrices.push({
      price_key: key,
      price_label: getPriceLabelForKey(key),
      price_pence: pence,
    });
  }

  if (pricing_basis === "Base price") {
    if (initialPrices.length !== 1 || initialPrices[0].price_key !== "base") {
      throw new Error(
        "Pricing basis 'Base price' requires a single 'base' price tier.",
      );
    }
  } else if (pricing_basis === "Size-based") {
    const allowed = new Set<PriceKey>([
      "single",
      "small_double",
      "double",
      "king_size",
    ]);
    if (initialPrices.some((p) => !allowed.has(p.price_key))) {
      throw new Error(
        "Size tier prices must use keys single, small_double, double, or king_size.",
      );
    }
  } else {
    const allowed = new Set<PriceKey>(["2_seater", "4_seater", "6_seater"]);
    if (initialPrices.some((p) => !allowed.has(p.price_key))) {
      throw new Error(
        "Chair count tier prices must use keys 2_seater, 4_seater, or 6_seater.",
      );
    }
  }

  const from_price_pence = Math.min(...initialPrices.map((p) => p.price_pence));

  return {
    name,
    h1,
    slug,
    canonical_path: `/products/${slug}/`,
    section,
    primary_category_id,
    extra_category_ids: Array.from(extraCategorySet),
    subcategory_collection,
    pricing_basis,
    from_price_pence,
    initialPrices,
    availability: rawAvailability,
    cod_eligible,
    short_description,
    full_description,
    dimensions,
    seo_title,
    meta_description,
    primary_keyword,
    robots_directive: robotsRaw,
  };
}

export type EditorOptionValueInput = {
  id?: string;
  value_key: string;
  label: string;
  is_active: boolean;
};

export type EditorOptionGroupInput = {
  id?: string;
  option_kind: Exclude<OptionKind, "NONE">;
  group_name: string;
  values: EditorOptionValueInput[];
};

export type EditorPriceTierInput = {
  id?: string;
  price_key: PriceKey;
  price_label: string;
  price_pence: number;
};

export type EditorBedAddonInput = {
  id?: string;
  addon_group: BedAddonGroup;
  option_name: string;
  option_detail: string | null;
  size: BedSize | null;
  price_pence: number;
};

export type EditorMaterialAdjustmentInput = {
  id?: string;
  material: UpholsteryMaterial;
  size: BedSize;
  adjustment_pence: number;
};

export type EditorWardrobeAddonInput = {
  id?: string;
  addon_product_id: string;
  addon_item: string;
  addon_price_pence: number;
};

export type EditorFixedComponentInput = {
  id?: string;
  component: string;
};

export type ProductConfigurationStructurePayload = {
  pricing_basis: PricingBasis;
  from_price_pence: number;
  product_model: ProductModel;
  optionGroups: EditorOptionGroupInput[];
  priceTiers: EditorPriceTierInput[];
  bedAddons: EditorBedAddonInput[];
  materialAdjustments: EditorMaterialAdjustmentInput[];
  wardrobeAddons: EditorWardrobeAddonInput[];
  fixedComponents: EditorFixedComponentInput[];
};

export function deriveProductModelFromGroups(
  groups: readonly { option_kind: Exclude<OptionKind, "NONE"> }[],
): ProductModel {
  const hasVariant = groups.some((g) => g.option_kind === "VARIANT");
  const hasAddon = groups.some((g) => g.option_kind === "ADDON");
  if (hasVariant && hasAddon) return "Variants + Add-ons";
  if (hasVariant) return "Variants only";
  if (hasAddon) return "Add-ons only";
  return "Simple product";
}

export function validateProductConfigurationStructureInput(
  productId: string,
  rawInput: unknown,
): ProductConfigurationStructurePayload {
  if (!isUuid(productId)) {
    throw new Error("Invalid or missing product ID.");
  }
  if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    throw new Error("Option and pricing configuration payload is invalid.");
  }

  const raw = rawInput as Record<string, unknown>;

  if (!isPricingBasis(raw.pricing_basis)) {
    throw new Error(
      "Pricing basis must be 'Base price', 'Size-based', or 'Set-size based'.",
    );
  }
  const pricing_basis = raw.pricing_basis;

  // 1. Validate Option Groups & Option Values
  const rawGroups = Array.isArray(raw.optionGroups) ? raw.optionGroups : [];
  const optionGroups: EditorOptionGroupInput[] = [];
  const seenGroupNames = new Set<string>();

  for (const rawGroup of rawGroups) {
    if (!rawGroup || typeof rawGroup !== "object") {
      throw new Error("Option group payload is invalid.");
    }
    const g = rawGroup as Record<string, unknown>;
    const kind = g.option_kind;
    if (kind !== "VARIANT" && kind !== "ADDON") {
      throw new Error("Option group kind must be 'VARIANT' or 'ADDON'.");
    }

    const groupName =
      typeof g.group_name === "string" ? g.group_name.trim() : "";
    if (!groupName || groupName.length > 100) {
      throw new Error("Option group name is required.");
    }
    if (seenGroupNames.has(groupName.toLowerCase())) {
      throw new Error(`Option group "${groupName}" cannot appear twice.`);
    }
    seenGroupNames.add(groupName.toLowerCase());

    const rawValues = Array.isArray(g.values) ? g.values : [];
    if (rawValues.length === 0) {
      throw new Error(
        `Option group "${groupName}" must include at least one value.`,
      );
    }

    const values: EditorOptionValueInput[] = [];
    const seenKeys = new Set<string>();
    for (const rawVal of rawValues) {
      if (!rawVal || typeof rawVal !== "object") {
        throw new Error(`Option value in "${groupName}" is invalid.`);
      }
      const v = rawVal as Record<string, unknown>;
      const label = typeof v.label === "string" ? v.label.trim() : "";
      if (!label) {
        throw new Error(`Option value label in "${groupName}" is required.`);
      }

      const rawKey =
        typeof v.value_key === "string" && v.value_key.trim()
          ? v.value_key.trim().toLowerCase()
          : toSnakeCaseValueKey(label);
      if (!rawKey || !VALUE_KEY_REGEX.test(rawKey)) {
        throw new Error(
          `Option value key "${rawKey}" in "${groupName}" must use lowercase letters, numbers, and underscores only.`,
        );
      }
      if (seenKeys.has(rawKey)) {
        throw new Error(
          `Option value key "${rawKey}" is duplicated inside "${groupName}".`,
        );
      }
      seenKeys.add(rawKey);

      values.push({
        ...(isUuid(v.id) ? { id: v.id.trim() } : {}),
        value_key: rawKey,
        label,
        is_active: typeof v.is_active === "boolean" ? v.is_active : true,
      });
    }

    if (!values.some((v) => v.is_active)) {
      throw new Error(
        `Option group "${groupName}" must have at least one active value.`,
      );
    }

    optionGroups.push({
      ...(isUuid(g.id) ? { id: g.id.trim() } : {}),
      option_kind: kind,
      group_name: groupName,
      values,
    });
  }

  // 2. Validate Material / Material-linked Colour prefix consistency
  const materialGroup = optionGroups.find(
    (g) => g.group_name === "Material" && g.option_kind === "VARIANT",
  );
  const materialLinkedColourGroup = optionGroups.find(
    (g) =>
      g.group_name === "Material-linked Colour" && g.option_kind === "VARIANT",
  );
  if (materialLinkedColourGroup) {
    if (!materialGroup) {
      throw new Error(
        "Option group 'Material' is required whenever 'Material-linked Colour' is configured.",
      );
    }
    const activeMaterialKeys = materialGroup.values
      .filter((v) => v.is_active)
      .map((v) => v.value_key);
    for (const colourVal of materialLinkedColourGroup.values.filter(
      (v) => v.is_active,
    )) {
      if (
        !activeMaterialKeys.some((matKey) =>
          colourVal.value_key.startsWith(`${matKey}_`),
        )
      ) {
        throw new Error(
          `Option value "${colourVal.label}" in Material-linked Colour must start with a material key prefix (e.g. "${activeMaterialKeys[0]}_...").`,
        );
      }
    }
  }

  // 3. Validate Base / Tier Prices against pricing_basis and active option groups
  const rawPrices = Array.isArray(raw.priceTiers) ? raw.priceTiers : [];
  if (rawPrices.length === 0) {
    throw new Error("Size tier or base pricing requires at least one price row.");
  }

  const priceTiers: EditorPriceTierInput[] = [];
  const seenPriceKeys = new Set<PriceKey>();
  for (const rawPrice of rawPrices) {
    if (!rawPrice || typeof rawPrice !== "object") {
      throw new Error("Price tier row is invalid.");
    }
    const p = rawPrice as Record<string, unknown>;
    const key = p.price_key as PriceKey;
    if (!ALLOWED_PRICE_KEYS.has(key) || seenPriceKeys.has(key)) {
      throw new Error(`Price key "${String(key)}" is invalid or duplicated.`);
    }
    const pence =
      typeof p.price_pence === "number" ? p.price_pence : Number(p.price_pence);
    if (!Number.isSafeInteger(pence) || pence < 0) {
      throw new Error("Price must be a non-negative integer in pence.");
    }
    seenPriceKeys.add(key);
    priceTiers.push({
      ...(isUuid(p.id) ? { id: p.id.trim() } : {}),
      price_key: key,
      price_label: getPriceLabelForKey(key),
      price_pence: pence,
    });
  }

  const sizeGroup = optionGroups.find(
    (g) => g.group_name === "Size" && g.option_kind === "VARIANT",
  );
  const chairGroup = optionGroups.find(
    (g) => g.group_name === "Chair Count" && g.option_kind === "VARIANT",
  );

  if (pricing_basis === "Base price") {
    if (priceTiers.length !== 1 || priceTiers[0].price_key !== "base") {
      throw new Error(
        "Pricing basis 'Base price' requires exactly one 'base' price row.",
      );
    }
  } else if (pricing_basis === "Size-based") {
    if (!sizeGroup) {
      throw new Error(
        "Option group 'Size' (VARIANT) is required when Pricing Basis is 'Size-based'.",
      );
    }
    const sizePresetByKey = new Map(
      SIZE_TIER_PRESETS.map((preset) => [
        preset.optionValueKey,
        preset.optionLabel,
      ]),
    );
    const activeSizeValues = sizeGroup.values.filter((v) => v.is_active);
    for (const sVal of activeSizeValues) {
      const canonicalLabel = sizePresetByKey.get(sVal.value_key);
      if (!canonicalLabel) {
        throw new Error(
          `Size tier key "${sVal.value_key}" is invalid: must be single, small_double, double, or king_size.`,
        );
      }
      if (sVal.label !== canonicalLabel) {
        throw new Error(
          `Size tier "${sVal.value_key}" must use canonical label "${canonicalLabel}" (found "${sVal.label}").`,
        );
      }
    }
    const sizeKeys = activeSizeValues.map((v) => v.value_key);
    for (const sk of sizeKeys) {
      if (!seenPriceKeys.has(sk as PriceKey)) {
        throw new Error(
          `Size tier price for "${sk}" is missing. Every active Size option must have a matching price row.`,
        );
      }
    }
    for (const pk of seenPriceKeys) {
      if (!sizeKeys.includes(pk)) {
        throw new Error(
          `Size tier price "${pk}" has no matching active value in the 'Size' option group.`,
        );
      }
    }
  } else {
    if (!chairGroup) {
      throw new Error(
        "Option group 'Chair Count' (VARIANT) is required when Pricing Basis is 'Set-size based'.",
      );
    }
    const chairKeys = chairGroup.values
      .filter((v) => v.is_active)
      .map((v) => `${v.value_key}_seater`);
    for (const ck of chairKeys) {
      if (!seenPriceKeys.has(ck as PriceKey)) {
        throw new Error(
          `Chair count tier price for "${ck}" is missing.`,
        );
      }
    }
    for (const pk of seenPriceKeys) {
      if (!chairKeys.includes(pk)) {
        throw new Error(
          `Chair count price "${pk}" has no matching active value in 'Chair Count'.`,
        );
      }
    }
  }

  // 4. Validate Material Price Adjustments (complete Size x Material coverage)
  const rawMaterials = Array.isArray(raw.materialAdjustments)
    ? raw.materialAdjustments
    : [];
  const materialAdjustments: EditorMaterialAdjustmentInput[] = [];
  const seenMatSize = new Set<string>();
  for (const rawMat of rawMaterials) {
    if (!rawMat || typeof rawMat !== "object") {
      throw new Error("Material adjustment row is invalid.");
    }
    const m = rawMat as Record<string, unknown>;
    const material = m.material as UpholsteryMaterial;
    const size = m.size as BedSize;
    if (!(ALLOWED_UPHOLSTERY_MATERIALS as readonly string[]).includes(material)) {
      throw new Error(`Material "${String(material)}" is not supported.`);
    }
    if (!(ALLOWED_BED_SIZES as readonly string[]).includes(size)) {
      throw new Error(`Material adjustment size "${String(size)}" is not valid.`);
    }
    const pence =
      typeof m.adjustment_pence === "number"
        ? m.adjustment_pence
        : Number(m.adjustment_pence);
    if (!Number.isSafeInteger(pence) || pence < 0) {
      throw new Error("Adjustment must be a non-negative integer in pence.");
    }
    const pairKey = `${material}__${size}`;
    if (seenMatSize.has(pairKey)) {
      throw new Error(
        `Material adjustment for ${material} (${size}) is duplicated.`,
      );
    }
    seenMatSize.add(pairKey);
    materialAdjustments.push({
      ...(isUuid(m.id) ? { id: m.id.trim() } : {}),
      material,
      size,
      adjustment_pence: pence,
    });
  }

  if (materialAdjustments.length > 0) {
    if (!sizeGroup || !materialGroup) {
      throw new Error(
        "Option groups 'Size' and 'Material' must both exist when material price adjustments are configured.",
      );
    }
    for (const sVal of sizeGroup.values.filter((v) => v.is_active)) {
      for (const mVal of materialGroup.values.filter((v) => v.is_active)) {
        const pairKey = `${mVal.label}__${sVal.label}`;
        if (!seenMatSize.has(pairKey)) {
          throw new Error(
            `Material adjustment is missing for ${mVal.label} (${sVal.label}). Every active Size x Material pair must have a surcharge row.`,
          );
        }
      }
    }
  }

  // 5. Validate Targeted Bed Add-ons
  const rawBedAddons = Array.isArray(raw.bedAddons) ? raw.bedAddons : [];
  const bedAddons: EditorBedAddonInput[] = [];
  for (const rawAddon of rawBedAddons) {
    if (!rawAddon || typeof rawAddon !== "object") {
      throw new Error("Bed add-on row is invalid.");
    }
    const a = rawAddon as Record<string, unknown>;
    const addonGroup = a.addon_group as BedAddonGroup;
    if (!(BED_ADDON_GROUPS as readonly string[]).includes(addonGroup)) {
      throw new Error(`Bed add-on group "${String(addonGroup)}" is invalid.`);
    }
    const optionName =
      typeof a.option_name === "string" ? a.option_name.trim() : "";
    if (!optionName) {
      throw new Error("Bed add-on option name is required.");
    }
    const optionDetail =
      typeof a.option_detail === "string" && a.option_detail.trim()
        ? a.option_detail.trim()
        : null;
    const size =
      a.size === null || a.size === undefined || a.size === ""
        ? null
        : (String(a.size).trim() as BedSize);
    if (size !== null && !(ALLOWED_BED_SIZES as readonly string[]).includes(size)) {
      throw new Error(`Bed add-on size "${size}" is invalid.`);
    }
    const pence =
      typeof a.price_pence === "number" ? a.price_pence : Number(a.price_pence);
    if (!Number.isSafeInteger(pence) || pence < 0) {
      throw new Error("Price must be a non-negative integer in pence.");
    }

    const expectedOptionGroupName = BED_ADDON_GROUP_TO_OPTION_NAME[addonGroup];
    const matchingGroup = optionGroups.find(
      (g) =>
        g.group_name === expectedOptionGroupName && g.option_kind === "ADDON",
    );
    if (!matchingGroup) {
      throw new Error(
        `Bed add-on "${optionName}" requires an ADDON option group named "${expectedOptionGroupName}".`,
      );
    }
    const expectedValueKey = computeBedAddonValueKey(optionName, optionDetail);
    if (!matchingGroup.values.some((v) => v.value_key === expectedValueKey)) {
      throw new Error(
        `Bed add-on "${optionName}" requires option value key "${expectedValueKey}" inside "${expectedOptionGroupName}".`,
      );
    }

    bedAddons.push({
      ...(isUuid(a.id) ? { id: a.id.trim() } : {}),
      addon_group: addonGroup,
      option_name: optionName,
      option_detail: optionDetail,
      size,
      price_pence: pence,
    });
  }

  // 6. Validate Wardrobe Companion Add-ons
  const rawWardrobe = Array.isArray(raw.wardrobeAddons)
    ? raw.wardrobeAddons
    : [];
  const wardrobeAddons: EditorWardrobeAddonInput[] = [];
  const seenCompanionIds = new Set<string>();
  const matchingFurnitureGroup = optionGroups.find(
    (g) =>
      g.group_name === "Matching Bedroom Furniture" &&
      g.option_kind === "ADDON",
  );

  for (const rawW of rawWardrobe) {
    if (!rawW || typeof rawW !== "object") {
      throw new Error("Wardrobe add-on row is invalid.");
    }
    const w = rawW as Record<string, unknown>;
    if (!isUuid(w.addon_product_id)) {
      throw new Error("Wardrobe add-on companion product ID is invalid.");
    }
    const addonProductId = w.addon_product_id.trim();
    if (addonProductId === productId.trim()) {
      throw new Error(
        "Wardrobe add-on companion product cannot be the product itself.",
      );
    }
    if (seenCompanionIds.has(addonProductId)) {
      throw new Error(
        "Wardrobe add-on companion product cannot be listed twice.",
      );
    }
    seenCompanionIds.add(addonProductId);

    const addonItem =
      typeof w.addon_item === "string" ? w.addon_item.trim() : "";
    if (!addonItem) {
      throw new Error("Wardrobe add-on item label is required.");
    }
    const pence =
      typeof w.addon_price_pence === "number"
        ? w.addon_price_pence
        : Number(w.addon_price_pence);
    if (!Number.isSafeInteger(pence) || pence < 0) {
      throw new Error("Price must be a non-negative integer in pence.");
    }

    if (!matchingFurnitureGroup) {
      throw new Error(
        "Wardrobe add-on requires an ADDON option group named 'Matching Bedroom Furniture'.",
      );
    }
    const expectedKey = toSnakeCaseValueKey(addonItem);
    if (!matchingFurnitureGroup.values.some((v) => v.value_key === expectedKey)) {
      throw new Error(
        `Wardrobe add-on "${addonItem}" requires option value key "${expectedKey}" inside 'Matching Bedroom Furniture'.`,
      );
    }

    wardrobeAddons.push({
      ...(isUuid(w.id) ? { id: w.id.trim() } : {}),
      addon_product_id: addonProductId,
      addon_item: addonItem,
      addon_price_pence: pence,
    });
  }

  // 7. Validate Fixed Included Components
  const rawComponents = Array.isArray(raw.fixedComponents)
    ? raw.fixedComponents
    : [];
  const fixedComponents: EditorFixedComponentInput[] = [];
  const seenComponents = new Set<string>();
  for (const rawComp of rawComponents) {
    if (!rawComp || typeof rawComp !== "object") continue;
    const c = rawComp as Record<string, unknown>;
    const comp = typeof c.component === "string" ? c.component.trim() : "";
    if (!comp) continue;
    const lower = comp.toLowerCase();
    if (seenComponents.has(lower)) {
      throw new Error(`Included component "${comp}" is duplicated.`);
    }
    seenComponents.add(lower);
    fixedComponents.push({
      ...(isUuid(c.id) ? { id: c.id.trim() } : {}),
      component: comp,
    });
  }

  const from_price_pence = Math.min(...priceTiers.map((p) => p.price_pence));

  return {
    pricing_basis,
    from_price_pence,
    product_model: deriveProductModelFromGroups(optionGroups),
    optionGroups,
    priceTiers,
    bedAddons,
    materialAdjustments,
    wardrobeAddons,
    fixedComponents,
  };
}
