import type { CategoryProductListItem } from "./types";

export interface CategoryFilterState {
  readonly sub?: string;
  readonly size?: string;
  readonly chairs?: string;
  readonly colour?: string;
  readonly material?: string;
  readonly minPrice?: number;
  readonly maxPrice?: number;
  readonly inStock?: boolean;
  readonly cod?: boolean;
}

export interface FacetOption {
  readonly value: string;
  readonly label: string;
  readonly count: number;
}

export interface CategoryFacets {
  readonly subcategories: readonly FacetOption[];
  readonly sizes: readonly FacetOption[];
  readonly chairs: readonly FacetOption[];
  readonly colours: readonly FacetOption[];
  readonly materials: readonly FacetOption[];
  readonly priceBounds: {
    readonly minPence: number;
    readonly maxPence: number;
  };
  readonly inStockCount: number;
  readonly codCount: number;
  readonly totalCount: number;
}

export interface ResolvedCardPrice {
  readonly pricePence: number;
  readonly label: string;
  readonly isExact: boolean;
}

export const COLOUR_SWATCH_MAP: Record<string, string> = {
  black: "#1C1C1E",
  charcoal_grey: "#3A3D40",
  dark_grey: "#4A4D50",
  grey: "#7C8085",
  light_grey: "#C5C7CB",
  steel: "#71797E",
  silver: "#D1D5DB",
  beige: "#D4C7B5",
  cream: "#F5F2EB",
  white: "#FAF9F6",
  pearl: "#EAE6DF",
  mink: "#8E7D73",
  brown: "#5C4033",
  walnut: "#4B3621",
  oak: "#B8860B",
  sage_green: "#8A9A86",
  sage: "#9EAB9A",
  forest_green: "#1E3F20",
  green: "#2E5339",
  teal: "#1F4E5B",
  blue: "#2A4B7C",
  pink: "#D9A0A0",
  mustard: "#D4A017",
  lime: "#A4C639",
  black_grey: "#333538",
  black_and_oak: "linear-gradient(135deg, #1C1C1E 50%, #B8860B 50%)",
  white_and_oak: "linear-gradient(135deg, #FAF9F6 50%, #B8860B 50%)",
  black_and_grey: "linear-gradient(135deg, #1C1C1E 50%, #7C8085 50%)",
  brown_and_beige: "linear-gradient(135deg, #5C4033 50%, #D4C7B5 50%)",
};

export function getColourSwatchBackground(colourKey: string): string {
  return COLOUR_SWATCH_MAP[colourKey.toLowerCase()] ?? "#8C5E35";
}

export function formatSizeLabel(sizeKey: string): string {
  switch (sizeKey) {
    case "single":
      return "Single";
    case "small_double":
      return "Small Double";
    case "double":
      return "Double";
    case "king_size":
      return "King Size";
    default:
      return sizeKey
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
  }
}

export function formatChairLabel(chairKey: string): string {
  return `${chairKey} Chairs`;
}

export function formatMaterialLabel(materialKey: string): string {
  switch (materialKey) {
    case "crush_velvet":
      return "Crush Velvet";
    case "plush_velvet":
      return "Plush Velvet";
    case "linen":
      return "Linen";
    case "linen_fabric":
      return "Linen Fabric";
    case "suede":
      return "Suede";
    default:
      return materialKey
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
  }
}

export function formatColourLabel(colourKey: string): string {
  return colourKey
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Safely parse category filter parameters from various formats (URLSearchParams, plain record, string).
 */
export function parseCategoryFilters(
  rawParams?:
    | URLSearchParams
    | Readonly<Record<string, string | string[] | undefined>>
    | string
    | null,
): CategoryFilterState {
  if (!rawParams) return {};

  const getParam = (key: string): string | undefined => {
    if (rawParams instanceof URLSearchParams) {
      const v = rawParams.get(key);
      return v?.trim() || undefined;
    }
    if (typeof rawParams === "string") {
      const sp = new URLSearchParams(rawParams);
      const v = sp.get(key);
      return v?.trim() || undefined;
    }
    const raw = rawParams[key];
    const str = Array.isArray(raw) ? raw[0] : raw;
    return typeof str === "string" ? str.trim() || undefined : undefined;
  };

  const state: { -readonly [K in keyof CategoryFilterState]: CategoryFilterState[K] } =
    {};

  const sub = getParam("sub");
  if (sub) state.sub = sub;

  const size = getParam("size")?.toLowerCase();
  if (size) state.size = size;

  const chairs = getParam("chairs");
  if (chairs) state.chairs = chairs;

  const colour = getParam("colour")?.toLowerCase();
  if (colour) state.colour = colour;

  const material = getParam("material")?.toLowerCase();
  if (material) state.material = material;

  const minPriceStr = getParam("minPrice");
  if (minPriceStr) {
    const val = parseInt(minPriceStr, 10);
    if (!isNaN(val) && val >= 0) state.minPrice = val;
  }

  const maxPriceStr = getParam("maxPrice");
  if (maxPriceStr) {
    const val = parseInt(maxPriceStr, 10);
    if (!isNaN(val) && val >= 0) state.maxPrice = val;
  }

  const inStock = getParam("inStock");
  if (inStock === "true" || inStock === "1") state.inStock = true;

  const cod = getParam("cod");
  if (cod === "true" || cod === "1") state.cod = true;

  return state;
}

export const PRODUCTS_PER_PAGE = 12;

/**
 * Safely parse category page number from searchParams or plain record.
 * Returns a valid 1-based integer (default 1).
 */
export function parseCategoryPage(
  rawParams?:
    | URLSearchParams
    | Readonly<Record<string, string | string[] | undefined>>
    | string
    | null,
): number {
  if (!rawParams) return 1;
  let valStr: string | undefined;
  if (rawParams instanceof URLSearchParams) {
    valStr = rawParams.get("page") ?? undefined;
  } else if (typeof rawParams === "string") {
    const sp = new URLSearchParams(rawParams);
    valStr = sp.get("page") ?? undefined;
  } else {
    const raw = rawParams.page;
    valStr = Array.isArray(raw) ? raw[0] : raw;
  }
  if (!valStr) return 1;
  const parsed = parseInt(valStr.trim(), 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export interface PaginatedCategoryProducts<T = CategoryProductListItem> {
  readonly items: readonly T[];
  readonly currentPage: number;
  readonly totalPages: number;
  readonly totalItems: number;
  readonly startIndex: number;
  readonly endIndex: number;
}

/**
 * Paginate category product listing items.
 * Clamps requestedPage to [1, totalPages] and slices the array.
 */
export function paginateCategoryProducts<T>(
  items: readonly T[],
  requestedPage: number,
  perPage: number = PRODUCTS_PER_PAGE,
): PaginatedCategoryProducts<T> {
  const totalItems = items.length;
  const safePerPage = Math.max(1, perPage);
  const totalPages = Math.max(1, Math.ceil(totalItems / safePerPage));
  const currentPage = Math.max(1, Math.min(requestedPage, totalPages));

  if (totalItems === 0) {
    return {
      items: [],
      currentPage: 1,
      totalPages: 1,
      totalItems: 0,
      startIndex: 0,
      endIndex: 0,
    };
  }

  const startOffset = (currentPage - 1) * safePerPage;
  const endOffset = Math.min(startOffset + safePerPage, totalItems);
  const slicedItems = items.slice(startOffset, endOffset);

  return {
    items: slicedItems,
    currentPage,
    totalPages,
    totalItems,
    startIndex: startOffset + 1,
    endIndex: endOffset,
  };
}

export type CategoryFilterUpdates = {
  [K in keyof CategoryFilterState]?: CategoryFilterState[K] | null;
} & {
  sort?: string | null;
  page?: number | string | null;
};

const GBP_FORMATTER = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

export function formatPrice(pence: number): string {
  return GBP_FORMATTER.format(pence / 100);
}

/**
 * Construct a clean URL string preserving active sort and filters while applying updates.
 * - Changing any filter or sort automatically drops page (resets to Page 1).
 * - Passing an explicit page > 1 appends page=N (page=1 is omitted for clean canonical URLs).
 */
export function buildCategoryFilterUrl(
  pathname: string,
  currentFilters: CategoryFilterState,
  currentSort?: string,
  updates?: CategoryFilterUpdates,
  currentPage?: number,
): string {
  const mergedFilters: Record<string, string> = {};

  // 1. Current filters
  if (currentFilters.sub) mergedFilters.sub = currentFilters.sub;
  if (currentFilters.size) mergedFilters.size = currentFilters.size;
  if (currentFilters.chairs) mergedFilters.chairs = currentFilters.chairs;
  if (currentFilters.colour) mergedFilters.colour = currentFilters.colour;
  if (currentFilters.material) mergedFilters.material = currentFilters.material;
  if (currentFilters.minPrice !== undefined)
    mergedFilters.minPrice = String(currentFilters.minPrice);
  if (currentFilters.maxPrice !== undefined)
    mergedFilters.maxPrice = String(currentFilters.maxPrice);
  if (currentFilters.inStock) mergedFilters.inStock = "true";
  if (currentFilters.cod) mergedFilters.cod = "true";

  let sortValue =
    currentSort && currentSort !== "featured" ? currentSort : undefined;

  let pageValue: string | undefined;

  // 2. Apply updates
  if (updates) {
    const hasFilterOrSortUpdate = Object.keys(updates).some((k) => k !== "page");

    for (const [key, val] of Object.entries(updates)) {
      if (key === "sort") {
        if (!val || val === "featured") {
          sortValue = undefined;
        } else {
          sortValue = String(val);
        }
      } else if (key === "page") {
        if (val !== undefined && val !== null && val !== "") {
          const num = Number(val);
          if (Number.isFinite(num) && num > 1) {
            pageValue = String(Math.floor(num));
          } else {
            pageValue = undefined;
          }
        } else {
          pageValue = undefined;
        }
      } else {
        if (val === undefined || val === null || val === "" || val === false) {
          delete mergedFilters[key];
        } else {
          mergedFilters[key] = String(val);
        }
      }
    }

    // Changing any filter or sort automatically drops page (resets to Page 1)
    if (hasFilterOrSortUpdate && updates.page === undefined) {
      pageValue = undefined;
    }
  } else if (currentPage && currentPage > 1) {
    pageValue = String(currentPage);
  }

  const finalParams: Record<string, string> = { ...mergedFilters };
  if (sortValue) {
    finalParams.sort = sortValue;
  }
  if (pageValue) {
    finalParams.page = pageValue;
  }

  const params = new URLSearchParams(finalParams);
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * Resolves the card price and label based on active variant filters.
 * When Size or Chairs is active, returns the exact matching tier price.
 */
export function resolveCardPrice(
  item: CategoryProductListItem,
  filters?: CategoryFilterState,
): ResolvedCardPrice {
  if (filters?.size && item.priceTiers?.length) {
    const matchingTier = item.priceTiers.find(
      (tier) => tier.price_key === filters.size,
    );
    if (matchingTier) {
      return {
        pricePence: matchingTier.price_pence,
        label: formatSizeLabel(filters.size),
        isExact: true,
      };
    }
  }

  if (filters?.chairs && item.priceTiers?.length) {
    const chairKey = `${filters.chairs}_seater`;
    const matchingTier = item.priceTiers.find(
      (tier) =>
        tier.price_key === chairKey || tier.price_key === filters.chairs,
    );
    if (matchingTier) {
      return {
        pricePence: matchingTier.price_pence,
        label: `${filters.chairs} Seater`,
        isExact: true,
      };
    }
  }

  return {
    pricePence: item.product.from_price_pence,
    label: "From",
    isExact: false,
  };
}

/**
 * Builds the canonical PDP link with variant query params attached for Smart Variant Carry-Over.
 */
export function buildProductCarryOverHref(
  canonicalPath: string,
  filters?: CategoryFilterState,
): string {
  if (!filters) return canonicalPath;
  const params = new URLSearchParams();
  if (filters.size) params.set("size", filters.size);
  if (filters.chairs) params.set("chairs", filters.chairs);
  if (filters.colour) params.set("colour", filters.colour);
  if (filters.material) params.set("material", filters.material);
  const qs = params.toString();
  return qs ? `${canonicalPath}?${qs}` : canonicalPath;
}

/**
 * Computes available category facets dynamically from category items (zero dead-ends).
 */
export function computeCategoryFacets(
  items: readonly CategoryProductListItem[],
): CategoryFacets {
  const subCounts = new Map<string, { label: string; count: number }>();
  const sizeCounts = new Map<string, number>();
  const chairCounts = new Map<string, number>();
  const colourCounts = new Map<string, number>();
  const materialCounts = new Map<string, number>();

  let minPence = Infinity;
  let maxPence = 0;
  let inStockCount = 0;
  let codCount = 0;

  for (const item of items) {
    const { product } = item;

    // Subcategories
    if (product.subcategory_collection) {
      const sub = product.subcategory_collection.trim();
      if (sub) {
        const existing = subCounts.get(sub) ?? { label: sub, count: 0 };
        subCounts.set(sub, { label: sub, count: existing.count + 1 });
      }
    }

    // Sizes
    const sizes = item.sizeKeys ?? [];
    for (const s of sizes) {
      sizeCounts.set(s, (sizeCounts.get(s) ?? 0) + 1);
    }

    // Chairs
    const chairs = item.chairKeys ?? [];
    for (const c of chairs) {
      chairCounts.set(c, (chairCounts.get(c) ?? 0) + 1);
    }

    // Colours
    const colours = item.colourKeys ?? [];
    for (const clr of colours) {
      colourCounts.set(clr, (colourCounts.get(clr) ?? 0) + 1);
    }

    // Materials
    const materials = item.materialKeys ?? [];
    for (const m of materials) {
      materialCounts.set(m, (materialCounts.get(m) ?? 0) + 1);
    }

    // Price range
    const basePence = product.from_price_pence;
    if (typeof basePence === "number" && basePence > 0) {
      if (basePence < minPence) minPence = basePence;
      if (basePence > maxPence) maxPence = basePence;
    }
    for (const tier of item.priceTiers ?? []) {
      if (tier.price_pence > maxPence) maxPence = tier.price_pence;
      if (tier.price_pence > 0 && tier.price_pence < minPence) {
        minPence = tier.price_pence;
      }
    }

    // In Stock & COD
    if (product.availability === "available") inStockCount++;
    if (product.cod_eligible) codCount++;
  }

  // Subcategories facet: only include if > 1 unique subcategory
  const subcategories: FacetOption[] =
    subCounts.size > 1
      ? Array.from(subCounts.entries()).map(([value, { label, count }]) => ({
          value,
          label,
          count,
        }))
      : [];

  // Size facet: sorted in standard bed dimension sequence
  const SIZE_ORDER = ["single", "small_double", "double", "king_size"];
  const sizes: FacetOption[] = Array.from(sizeCounts.entries())
    .map(([value, count]) => ({
      value,
      label: formatSizeLabel(value),
      count,
    }))
    .sort((a, b) => {
      const idxA = SIZE_ORDER.indexOf(a.value);
      const idxB = SIZE_ORDER.indexOf(b.value);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.label.localeCompare(b.label);
    });

  // Chair count facet: sorted numerically
  const chairs: FacetOption[] = Array.from(chairCounts.entries())
    .map(([value, count]) => ({
      value,
      label: formatChairLabel(value),
      count,
    }))
    .sort((a, b) => parseInt(a.value, 10) - parseInt(b.value, 10));

  // Colour facet: sorted by count descending, then name
  const colours: FacetOption[] = Array.from(colourCounts.entries())
    .map(([value, count]) => ({
      value,
      label: formatColourLabel(value),
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  // Material facet: sorted by count descending
  const materials: FacetOption[] = Array.from(materialCounts.entries())
    .map(([value, count]) => ({
      value,
      label: formatMaterialLabel(value),
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    subcategories,
    sizes,
    chairs,
    colours,
    materials,
    priceBounds: {
      minPence: minPence === Infinity ? 0 : minPence,
      maxPence: maxPence === 0 ? 100000 : maxPence,
    },
    inStockCount,
    codCount,
    totalCount: items.length,
  };
}

/**
 * Filters items against active CategoryFilterState and attaches resolved_price_pence.
 */
export function filterCategoryProducts(
  items: readonly CategoryProductListItem[],
  filters: CategoryFilterState,
): CategoryProductListItem[] {
  return items
    .filter((item) => {
      const { product } = item;

      // 1. Subcategory
      if (filters.sub) {
        const itemSub = product.subcategory_collection?.trim().toLowerCase();
        if (itemSub !== filters.sub.trim().toLowerCase()) {
          return false;
        }
      }

      // 2. Size
      if (filters.size) {
        const itemSizes = item.sizeKeys;
        const hasSize =
          itemSizes && itemSizes.length > 0
            ? itemSizes.includes(filters.size)
            : item.priceTiers?.some((t) => t.price_key === filters.size);
        if (!hasSize) return false;
      }

      // 3. Chairs
      if (filters.chairs) {
        const itemChairs = item.chairKeys;
        const chairKey = `${filters.chairs}_seater`;
        const hasChairs =
          itemChairs && itemChairs.length > 0
            ? itemChairs.includes(filters.chairs)
            : item.priceTiers?.some(
                (t) => t.price_key === chairKey || t.price_key === filters.chairs,
              );
        if (!hasChairs) return false;
      }

      // 4. Colour
      if (filters.colour) {
        const itemColours = item.colourKeys ?? [];
        if (!itemColours.includes(filters.colour)) {
          return false;
        }
      }

      // 5. Material
      if (filters.material) {
        const itemMaterials = item.materialKeys ?? [];
        if (!itemMaterials.includes(filters.material)) {
          return false;
        }
      }

      // 6. In Stock
      if (filters.inStock && product.availability !== "available") {
        return false;
      }

      // 7. Cash on Delivery
      if (filters.cod && !product.cod_eligible) {
        return false;
      }

      // 8. Price Range (in GBP pounds against resolved card price)
      const resolved = resolveCardPrice(item, filters);
      if (filters.minPrice !== undefined) {
        if (resolved.pricePence < filters.minPrice * 100) {
          return false;
        }
      }
      if (filters.maxPrice !== undefined) {
        if (resolved.pricePence > filters.maxPrice * 100) {
          return false;
        }
      }

      return true;
    })
    .map((item) => {
      const resolved = resolveCardPrice(item, filters);
      return {
        ...item,
        resolved_price_pence: resolved.pricePence,
      };
    });
}
