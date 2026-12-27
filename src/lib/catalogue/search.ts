import type { ProductRow } from "@/types/database";
import type { PublicProductWithImage } from "./types";

/**
 * Evaluates whether a product matches a given search query case-insensitively across
 * product title (name), slug, category (section), subcategory (subcategory_collection),
 * and descriptions (short_description, full_description).
 */
export function matchesProductSearch(
  product: ProductRow,
  query: string,
): boolean {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return false;

  const searchableText = [
    product.name,
    product.slug,
    product.section,
    product.subcategory_collection,
    product.short_description,
    product.full_description,
    product.primary_keyword,
    product.secondary_keywords,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  // Check if entire query string appears contiguously
  if (searchableText.includes(normalizedQuery)) return true;

  // Multi-term match: every whitespace-delimited word must match
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return (
    tokens.length > 0 &&
    tokens.every((token) => searchableText.includes(token))
  );
}

/**
 * Filters a list of products by the search query.
 */
export function filterProductsBySearch<T extends ProductRow>(
  products: readonly T[],
  query: string,
): T[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  return products.filter((product) => matchesProductSearch(product, trimmed));
}

/**
 * Retrieves all public products from the catalogue and filters them by the search query.
 */
export async function searchCatalogueProducts(
  query: string,
): Promise<PublicProductWithImage[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const { getAllPublicProducts } = await import("./repository.ts");
  const products = await getAllPublicProducts();
  return filterProductsBySearch(products, trimmed);
}
