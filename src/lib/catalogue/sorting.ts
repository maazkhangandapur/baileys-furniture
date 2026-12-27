export type CategorySortOption =
  | "featured"
  | "price-asc"
  | "price-desc"
  | "name-asc";

export const CATEGORY_SORT_OPTIONS: readonly CategorySortOption[] = [
  "featured",
  "price-asc",
  "price-desc",
  "name-asc",
] as const;

export const CATEGORY_SORT_LABELS: Record<CategorySortOption, string> = {
  featured: "Featured",
  "price-asc": "Price: Low to High",
  "price-desc": "Price: High to Low",
  "name-asc": "Name: A to Z",
} as const;

export type SortableProductItem =
  | {
      name: string;
      base_price?: number | null;
      price?: number | null;
      from_price_pence?: number | null;
      resolved_price_pence?: number | null;
    }
  | {
      resolved_price_pence?: number | null;
      product: {
        name: string;
        base_price?: number | null;
        price?: number | null;
        from_price_pence?: number | null;
        resolved_price_pence?: number | null;
      };
    };

export function parseCategorySort(
  value?: string | string[] | null,
): CategorySortOption {
  if (!value) return "featured";
  const str = Array.isArray(value) ? value[0] : value;
  if (typeof str !== "string") return "featured";

  const trimmed = str.trim().toLowerCase();
  switch (trimmed) {
    case "price-asc":
    case "price-desc":
    case "name-asc":
    case "featured":
      return trimmed as CategorySortOption;
    default:
      return "featured";
  }
}

function getItemPrice(item: unknown): number | null {
  if (!item || typeof item !== "object") return null;
  const obj = item as Record<string, unknown>;

  if (
    typeof obj.resolved_price_pence === "number" &&
    Number.isFinite(obj.resolved_price_pence)
  ) {
    return obj.resolved_price_pence;
  }

  if (obj.product && typeof obj.product === "object") {
    return getItemPrice(obj.product);
  }

  if (
    typeof obj.from_price_pence === "number" &&
    Number.isFinite(obj.from_price_pence)
  ) {
    return obj.from_price_pence;
  }
  if (typeof obj.price === "number" && Number.isFinite(obj.price)) {
    return obj.price;
  }
  if (typeof obj.base_price === "number" && Number.isFinite(obj.base_price)) {
    return obj.base_price;
  }

  return null;
}

function getItemName(item: unknown): string {
  if (!item || typeof item !== "object") return "";
  const obj = item as Record<string, unknown>;

  if (obj.product && typeof obj.product === "object") {
    return getItemName(obj.product);
  }

  if (typeof obj.name === "string") return obj.name.trim();
  if (typeof obj.title === "string") return obj.title.trim();

  return "";
}

export function sortCategoryProducts<T extends SortableProductItem>(
  products: readonly T[],
  sort: CategorySortOption,
): T[] {
  const items = [...products];

  switch (sort) {
    case "featured":
      return items;

    case "price-asc":
      return items.sort((a, b) => {
        const priceA = getItemPrice(a);
        const priceB = getItemPrice(b);

        if (priceA === null && priceB === null) {
          return getItemName(a).localeCompare(getItemName(b), "en-GB", {
            sensitivity: "base",
          });
        }
        if (priceA === null) return 1;
        if (priceB === null) return -1;
        if (priceA !== priceB) return priceA - priceB;

        return getItemName(a).localeCompare(getItemName(b), "en-GB", {
          sensitivity: "base",
        });
      });

    case "price-desc":
      return items.sort((a, b) => {
        const priceA = getItemPrice(a);
        const priceB = getItemPrice(b);

        if (priceA === null && priceB === null) {
          return getItemName(a).localeCompare(getItemName(b), "en-GB", {
            sensitivity: "base",
          });
        }
        if (priceA === null) return 1;
        if (priceB === null) return -1;
        if (priceA !== priceB) return priceB - priceA;

        return getItemName(a).localeCompare(getItemName(b), "en-GB", {
          sensitivity: "base",
        });
      });

    case "name-asc":
      return items.sort((a, b) =>
        getItemName(a).localeCompare(getItemName(b), "en-GB", {
          sensitivity: "base",
        }),
      );

    default:
      return items;
  }
}
