const CATEGORY_PATH_PATTERN = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)+$/;
const PRODUCT_PATH_PATTERN = /^\/products\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;

const RESERVED_ROOT_SEGMENTS = new Set([
  "account",
  "api",
  "admin",
  "auth",
  "basket",
  "checkout",
  "faq",
  "favicon.ico",
  "forgot-password",
  "login",
  "privacy-policy",
  "products",
  "register",
  "reset-password",
  "returns",
  "robots.txt",
  "search",
  "sitemap.xml",
  "terms",
  "track-order",
  "_next",
]);

export function categorySegmentsToPath(segments: readonly string[]): string | null {
  if (segments.length === 0 || RESERVED_ROOT_SEGMENTS.has(segments[0])) {
    return null;
  }

  const path = `/${segments.join("/")}/`;
  return CATEGORY_PATH_PATTERN.test(path) ? path : null;
}

export function categoryPathToSegments(path: string): string[] | null {
  if (!CATEGORY_PATH_PATTERN.test(path)) return null;

  const segments = path.split("/").filter(Boolean);
  return RESERVED_ROOT_SEGMENTS.has(segments[0]) ? null : segments;
}

export function isCanonicalProductPath(path: string, slug: string): boolean {
  return PRODUCT_PATH_PATTERN.test(path) && path === `/products/${slug}/`;
}
