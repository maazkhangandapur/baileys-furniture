export const WISHLIST_STORAGE_VERSION = 1 as const;
export const WISHLIST_STORAGE_KEY = "baileys-furniture:wishlist:v1";
export const MAX_WISHLIST_ITEMS = 100;

export type WishlistItem = Readonly<{
  slug: string;
  name: string;
  price: number;
  categoryPath: string;
  section?: string;
  image?: string;
}>;

export type StoredWishlist = Readonly<{
  version: typeof WISHLIST_STORAGE_VERSION;
  items: readonly WishlistItem[];
}>;

export class WishlistModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WishlistModelError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 160;
}

function isValidName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 200;
}

function isValidPrice(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isValidCategoryPath(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 300;
}

export function parseWishlistItem(value: unknown): WishlistItem | null {
  if (!isRecord(value)) return null;

  if (
    !isValidSlug(value.slug) ||
    !isValidName(value.name) ||
    !isValidPrice(value.price) ||
    !isValidCategoryPath(value.categoryPath)
  ) {
    return null;
  }

  return {
    slug: value.slug.trim(),
    name: value.name.trim(),
    price: Math.round(value.price),
    categoryPath: value.categoryPath.trim(),
    ...(typeof value.section === "string" && value.section.trim()
      ? { section: value.section.trim() }
      : {}),
    ...(typeof value.image === "string" && value.image.trim()
      ? { image: value.image.trim() }
      : {}),
  };
}

export function emptyWishlist(): StoredWishlist {
  return {
    version: WISHLIST_STORAGE_VERSION,
    items: [],
  };
}

export function parseStoredWishlistJson(raw: string | null): StoredWishlist {
  if (!raw) return emptyWishlist();

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return emptyWishlist();

    if (parsed.version !== WISHLIST_STORAGE_VERSION || !Array.isArray(parsed.items)) {
      return emptyWishlist();
    }

    const seenSlugs = new Set<string>();
    const validItems: WishlistItem[] = [];

    for (const rawItem of parsed.items) {
      if (validItems.length >= MAX_WISHLIST_ITEMS) break;
      const item = parseWishlistItem(rawItem);
      if (item && !seenSlugs.has(item.slug)) {
        seenSlugs.add(item.slug);
        validItems.push(item);
      }
    }

    return {
      version: WISHLIST_STORAGE_VERSION,
      items: validItems,
    };
  } catch {
    return emptyWishlist();
  }
}

export function isItemSaved(wishlist: StoredWishlist, slug: string): boolean {
  const normalizedSlug = slug.trim();
  return wishlist.items.some((item) => item.slug === normalizedSlug);
}

export function addWishlistItem(
  wishlist: StoredWishlist,
  itemInput: WishlistItem,
): StoredWishlist {
  const parsed = parseWishlistItem(itemInput);
  if (!parsed) {
    throw new WishlistModelError("Cannot add invalid item to wishlist.");
  }

  // If already exists, move to top or replace
  const filtered = wishlist.items.filter((item) => item.slug !== parsed.slug);

  if (filtered.length >= MAX_WISHLIST_ITEMS) {
    throw new WishlistModelError(
      `Wishlist cannot exceed ${MAX_WISHLIST_ITEMS} items.`,
    );
  }

  return {
    version: WISHLIST_STORAGE_VERSION,
    items: [parsed, ...filtered],
  };
}

export function removeWishlistItem(
  wishlist: StoredWishlist,
  slug: string,
): StoredWishlist {
  const normalizedSlug = slug.trim();
  const nextItems = wishlist.items.filter((item) => item.slug !== normalizedSlug);

  if (nextItems.length === wishlist.items.length) {
    return wishlist;
  }

  return {
    version: WISHLIST_STORAGE_VERSION,
    items: nextItems,
  };
}

export function toggleWishlistItem(
  wishlist: StoredWishlist,
  itemInput: WishlistItem,
): StoredWishlist {
  const normalizedSlug = itemInput.slug.trim();
  if (isItemSaved(wishlist, normalizedSlug)) {
    return removeWishlistItem(wishlist, normalizedSlug);
  }
  return addWishlistItem(wishlist, itemInput);
}
