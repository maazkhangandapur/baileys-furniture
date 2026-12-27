export const CATALOGUE_CACHE_TAG = "catalogue";
export const CATEGORY_ROUTES_CACHE_TAG = "catalogue:category-routes";
export const PRODUCT_ROUTES_CACHE_TAG = "catalogue:product-routes";

export function categoryCacheTag(identifier: string): string {
  return `catalogue:category:${identifier}`;
}

export function productCacheTag(identifier: string): string {
  return `catalogue:product:${identifier}`;
}

