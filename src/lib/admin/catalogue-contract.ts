import type { ProductAvailability } from "@/types/database";

export type AdminProductPriceRow = {
  id: string;
  price_code: string;
  price_key: string;
  price_pence: number;
  from_price_pence: number;
};

export type AdminBedAddonRow = {
  id: string;
  addon_group: string;
  option_name: string;
  option_detail: string | null;
  size: string | null;
  price_pence: number;
  target_product_id: string | null;
  isShared?: boolean;
  updated_at: string;
};

export type AdminMaterialAdjustmentRow = {
  id: string;
  product_id?: string;
  material: string;
  size: string;
  adjustment_pence: number;
  updated_at: string;
};

export type AdminWardrobeAddonRow = {
  id: string;
  complete_set_product_id: string;
  complete_set_product_name: string;
  addon_item: string;
  addon_price_pence: number;
  updated_at: string;
};

export type AdminPricingAddonsData = {
  bedAddons: AdminBedAddonRow[];
  materialAdjustments: AdminMaterialAdjustmentRow[];
  wardrobeAddons: AdminWardrobeAddonRow[];
};

export type AdminProductSummary = {
  id: string;
  product_code: string;
  name: string;
  slug: string;
  canonical_path: string;
  pricing_basis: string;
  from_price_pence: number;
  availability: ProductAvailability;
  cod_eligible: boolean;
  import_ready?: boolean;
  category_paths?: string[];
  imageCount: number;
  primaryImageUrl: string | null;
  prices: AdminProductPriceRow[];
  bedAddons: AdminBedAddonRow[];
  materialAdjustments: AdminMaterialAdjustmentRow[];
  wardrobeAddons: AdminWardrobeAddonRow[];
  updated_at: string;
};

export type AdminCatalogueProduct = AdminProductSummary;

export type UpdateProductInput = {
  productId: string;
  availability: ProductAvailability;
  cod_eligible: boolean;
  from_price_pence: number;
};

export type ExistingPriceRow = {
  id: string;
  price_key: string;
  price_pence: number;
  from_price_pence: number;
};

export type ProductPriceUpdateTarget = {
  id: string;
  price_pence: number;
  from_price_pence: number;
};

/**
 * Calculates updated price_pence and from_price_pence for existing product_prices rows
 * based on the product's pricing basis and the change in base price.
 */
export function calculateSyncedProductPrices(params: {
  pricingBasis: string;
  currentProductFromPricePence: number;
  newFromPricePence: number;
  existingPrices: readonly ExistingPriceRow[];
}): ProductPriceUpdateTarget[] {
  const {
    pricingBasis,
    currentProductFromPricePence,
    newFromPricePence,
    existingPrices,
  } = params;

  if (!existingPrices || existingPrices.length === 0) {
    return [];
  }

  const delta = newFromPricePence - currentProductFromPricePence;

  const isCaseA =
    pricingBasis === "Base price" ||
    existingPrices.length <= 1 ||
    existingPrices.every((p) => p.price_key === "base");

  if (isCaseA) {
    if (delta === 0) {
      const drifted = existingPrices.filter(
        (row) =>
          row.price_pence !== newFromPricePence ||
          row.from_price_pence !== newFromPricePence,
      );
      if (drifted.length === 0) return [];
      return drifted.map((row) => ({
        id: row.id,
        price_pence: newFromPricePence,
        from_price_pence: newFromPricePence,
      }));
    }

    return existingPrices.map((row) => ({
      id: row.id,
      price_pence: newFromPricePence,
      from_price_pence: newFromPricePence,
    }));
  }

  // Case B: Multi-variant (Size-based / Set-size based)
  if (delta === 0) {
    return [];
  }

  return existingPrices.map((row) => {
    const newPricePence = Math.max(0, row.price_pence + delta);
    const newFromPricePenceClamped = Math.max(
      0,
      Math.min(newPricePence, newFromPricePence),
    );

    return {
      id: row.id,
      price_pence: newPricePence,
      from_price_pence: newFromPricePenceClamped,
    };
  });
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Safely parses a user-entered GBP amount string or number to integer pence.
 * e.g., "499.00" -> 49900, "£499" -> 49900, 499.99 -> 49999.
 */
export function parsePoundsToPence(pounds: string | number): number {
  if (typeof pounds === "number") {
    if (!Number.isFinite(pounds) || pounds < 0) {
      throw new Error("Price must be a non-negative number.");
    }
    return Math.round(pounds * 100);
  }

  const cleaned = String(pounds).trim().replace(/^£/, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error("Price must be a valid GBP amount (e.g. 499.00 or 499).");
  }

  const num = parseFloat(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error("Price must be a non-negative amount.");
  }

  return Math.round(num * 100);
}

/**
 * Safely attempts to parse a user-entered GBP amount to integer pence without throwing.
 * Useful for live UI previews while the admin is typing partial values like "299." or "".
 */
export function tryParsePoundsToPence(pounds: string | number): number | null {
  try {
    return parsePoundsToPence(pounds);
  } catch {
    return null;
  }
}

/**
 * Formats integer pence to a standard 2-decimal GBP pounds string without symbol.
 * e.g., 49900 -> "499.00", 2999 -> "29.99".
 */
export function formatPenceToPounds(pence: number): string {
  if (typeof pence !== "number" || !Number.isFinite(pence) || pence < 0) {
    return "0.00";
  }
  return (pence / 100).toFixed(2);
}

/**
 * Validates product mutation parameters prior to executing database updates.
 */
export function validateProductUpdateInput(input: unknown): UpdateProductInput {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid product update payload.");
  }

  const raw = input as Record<string, unknown>;

  const productId = String(raw.productId ?? "").trim();
  if (!productId || !UUID_PATTERN.test(productId)) {
    throw new Error("Invalid or missing product ID.");
  }

  const availability = String(raw.availability ?? "").trim();
  if (availability !== "available" && availability !== "out_of_stock") {
    throw new Error("Availability must be either 'available' or 'out_of_stock'.");
  }

  if (typeof raw.cod_eligible !== "boolean") {
    throw new Error("COD eligibility must be a boolean.");
  }

  const pence =
    typeof raw.from_price_pence === "number"
      ? raw.from_price_pence
      : Number(raw.from_price_pence);

  if (!Number.isSafeInteger(pence) || pence < 0) {
    throw new Error("Base price must be a non-negative integer in pence.");
  }

  return {
    productId,
    availability: availability as ProductAvailability,
    cod_eligible: raw.cod_eligible,
    from_price_pence: pence,
  };
}

const PRICE_KEY_LABELS: Record<string, string> = {
  base: "Base Price",
  single: "Single",
  small_double: "Small Double",
  double: "Double",
  king_size: "King Size",
  "2_seater": "2 Seater",
  "4_seater": "4 Seater",
  "6_seater": "6 Seater",
};

/**
 * Formats a database price_key identifier to a human-readable label.
 * e.g., "small_double" -> "Small Double", "king_size" -> "King Size", "4_seater" -> "4 Seater", "base" -> "Base Price".
 */
export function formatPriceKeyLabel(priceKey: string): string {
  const trimmed = String(priceKey ?? "").trim();
  const normalized = trimmed.toLowerCase();
  if (PRICE_KEY_LABELS[normalized]) {
    return PRICE_KEY_LABELS[normalized];
  }
  return trimmed
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export type UpdateProductTierPriceItem = {
  id: string;
  price_pence: number;
};

export type UpdateProductTierPricesInput = {
  productId: string;
  tierPrices: UpdateProductTierPriceItem[];
};

/**
 * Validates product tier prices mutation payload prior to executing database updates.
 */
export function validateProductTierPricesInput(
  input: unknown,
): UpdateProductTierPricesInput {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid tier prices update payload.");
  }

  const raw = input as Record<string, unknown>;

  const productId = String(raw.productId ?? "").trim();
  if (!productId || !UUID_PATTERN.test(productId)) {
    throw new Error("Invalid or missing product ID.");
  }

  const rawPrices = raw.tierPrices ?? raw.prices;
  if (!Array.isArray(rawPrices) || rawPrices.length === 0) {
    throw new Error("Tier prices must be a non-empty array.");
  }

  const tierPrices: UpdateProductTierPriceItem[] = rawPrices.map(
    (item, index) => {
      if (!item || typeof item !== "object") {
        throw new Error(`Invalid tier price entry at index ${index}.`);
      }
      const rawItem = item as Record<string, unknown>;
      const id = String(rawItem.id ?? "").trim();
      if (!id || !UUID_PATTERN.test(id)) {
        throw new Error(`Invalid or missing price row ID at index ${index}.`);
      }
      const pence =
        typeof rawItem.price_pence === "number"
          ? rawItem.price_pence
          : Number(rawItem.price_pence);
      if (!Number.isSafeInteger(pence) || pence < 0) {
        throw new Error(
          `Price must be a non-negative integer in pence at index ${index}.`,
        );
      }
      return { id, price_pence: pence };
    },
  );

  return {
    productId,
    tierPrices,
  };
}

/**
 * Returns the minimum price_pence across an array of price tier items.
 */
export function computeMinFromPricePence(
  rows: ReadonlyArray<{ price_pence: number }>,
): number {
  if (!rows || rows.length === 0) {
    throw new Error("Cannot compute minimum price from an empty list of rows.");
  }
  return Math.min(...rows.map((r) => r.price_pence));
}

export type UpdateBedAddonPriceInput = {
  id: string;
  price_pence: number;
};

export function validateBedAddonPriceInput(
  input: unknown,
): UpdateBedAddonPriceInput {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid bed add-on update payload.");
  }

  const raw = input as Record<string, unknown>;
  const id = String(raw.id ?? "").trim();
  if (!id || !UUID_PATTERN.test(id)) {
    throw new Error("Invalid or missing bed add-on ID.");
  }

  const pence =
    typeof raw.price_pence === "number"
      ? raw.price_pence
      : Number(raw.price_pence);

  if (!Number.isSafeInteger(pence) || pence < 0) {
    throw new Error("Price must be a non-negative integer in pence.");
  }

  return { id, price_pence: pence };
}

export type UpdateMaterialAdjustmentInput = {
  id: string;
  adjustment_pence: number;
};

export function validateMaterialAdjustmentInput(
  input: unknown,
): UpdateMaterialAdjustmentInput {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid material price adjustment payload.");
  }

  const raw = input as Record<string, unknown>;
  const id = String(raw.id ?? "").trim();
  if (!id || !UUID_PATTERN.test(id)) {
    throw new Error("Invalid or missing adjustment ID.");
  }

  const pence =
    typeof raw.adjustment_pence === "number"
      ? raw.adjustment_pence
      : Number(raw.adjustment_pence);

  if (!Number.isSafeInteger(pence) || pence < 0) {
    throw new Error("Adjustment must be a non-negative integer in pence.");
  }

  return { id, adjustment_pence: pence };
}

export type UpdateWardrobeAddonPriceInput = {
  id: string;
  addon_price_pence: number;
};

export function validateWardrobeAddonPriceInput(
  input: unknown,
): UpdateWardrobeAddonPriceInput {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid wardrobe add-on update payload.");
  }

  const raw = input as Record<string, unknown>;
  const id = String(raw.id ?? "").trim();
  if (!id || !UUID_PATTERN.test(id)) {
    throw new Error("Invalid or missing wardrobe add-on ID.");
  }

  const pence =
    typeof raw.addon_price_pence === "number"
      ? raw.addon_price_pence
      : Number(raw.addon_price_pence);

  if (!Number.isSafeInteger(pence) || pence < 0) {
    throw new Error("Price must be a non-negative integer in pence.");
  }

  return { id, addon_price_pence: pence };
}

export type AdminCatalogueFilterInput = {
  search: string;
  availability: "all" | ProductAvailability;
  categoryPath: string | null;
  missingImagesOnly: boolean;
  archiveView?: "active" | "archived" | "all";
};

/**
 * Counts archived products (`import_ready === false`).
 */
export function countArchivedProducts(
  products: readonly Pick<AdminProductSummary, "import_ready">[],
): number {
  let count = 0;
  for (const product of products) {
    if (product.import_ready === false) count++;
  }
  return count;
}

/**
 * Computes summary badge counts for active (non-archived) admin catalogue tabs.
 */
export function computeAdminCatalogueCounts(
  products: readonly Pick<
    AdminProductSummary,
    "availability" | "imageCount" | "import_ready"
  >[],
): {
  all: number;
  available: number;
  out_of_stock: number;
  missingImages: number;
} {
  let all = 0;
  let available = 0;
  let outOfStock = 0;
  let missingImages = 0;

  for (const product of products) {
    if (product.import_ready === false) continue;
    all++;
    if (product.availability === "available") available++;
    else outOfStock++;

    if ((product.imageCount ?? 0) === 0) {
      missingImages++;
    }
  }

  return {
    all,
    available,
    out_of_stock: outOfStock,
    missingImages,
  };
}

/**
 * Filters admin catalogue rows by archive status, availability tab, category path,
 * search query, and optional missing-images toggle.
 */
export function filterAdminCatalogueProducts<
  T extends Pick<
    AdminProductSummary,
    | "name"
    | "product_code"
    | "slug"
    | "availability"
    | "category_paths"
    | "imageCount"
    | "import_ready"
  >,
>(products: readonly T[], filter: AdminCatalogueFilterInput): T[] {
  const q = filter.search.trim().toLowerCase();
  const archiveView = filter.archiveView ?? "active";

  return products.filter((product) => {
    const isArchived = product.import_ready === false;
    if (archiveView === "active" && isArchived) return false;
    if (archiveView === "archived" && !isArchived) return false;

    if (
      filter.availability !== "all" &&
      product.availability !== filter.availability
    ) {
      return false;
    }
    if (filter.missingImagesOnly && (product.imageCount ?? 0) > 0) {
      return false;
    }
    if (filter.categoryPath) {
      const paths = product.category_paths ?? [];
      if (!paths.includes(filter.categoryPath)) {
        return false;
      }
    }
    if (!q) return true;
    return (
      product.name.toLowerCase().includes(q) ||
      product.product_code.toLowerCase().includes(q) ||
      product.slug.toLowerCase().includes(q)
    );
  });
}
