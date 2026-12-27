import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const wishlistModel = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "wishlist", "model.ts"),
  ).href
);

const {
  WISHLIST_STORAGE_KEY,
  WISHLIST_STORAGE_VERSION,
  MAX_WISHLIST_ITEMS,
  emptyWishlist,
  parseStoredWishlistJson,
  parseWishlistItem,
  isItemSaved,
  addWishlistItem,
  removeWishlistItem,
  toggleWishlistItem,
  WishlistModelError,
} = wishlistModel;

const sampleItemA = {
  slug: "oxford-chesterfield-upholstered-bed",
  name: "Oxford Chesterfield Upholstered Bed",
  price: 49900,
  categoryPath: "/beds/oxford-chesterfield-upholstered-bed/",
  section: "Beds",
};

const sampleItemB = {
  slug: "kensington-ottoman-storage-bed",
  name: "Kensington Ottoman Storage Bed",
  price: 64900,
  categoryPath: "/beds/kensington-ottoman-storage-bed/",
  section: "Beds",
};

test("WISHLIST_STORAGE_KEY matches the baileys-furniture standard format", () => {
  assert.equal(WISHLIST_STORAGE_KEY, "baileys-furniture:wishlist:v1");
  assert.equal(WISHLIST_STORAGE_VERSION, 1);
  assert.equal(MAX_WISHLIST_ITEMS, 100);
});

test("emptyWishlist returns a valid empty container", () => {
  const empty = emptyWishlist();
  assert.equal(empty.version, 1);
  assert.deepEqual(empty.items, []);
});

test("parseWishlistItem validates required fields and cleans strings", () => {
  assert.equal(parseWishlistItem(null), null);
  assert.equal(parseWishlistItem(undefined), null);
  assert.equal(parseWishlistItem("string"), null);
  assert.equal(parseWishlistItem({}), null);
  assert.equal(parseWishlistItem({ slug: "" }), null);
  assert.equal(parseWishlistItem({ slug: "a", name: "", price: 100, categoryPath: "/a" }), null);
  assert.equal(parseWishlistItem({ slug: "a", name: "b", price: -10, categoryPath: "/a" }), null);

  const valid = parseWishlistItem({
    slug: "  my-slug  ",
    name: "  My Bed  ",
    price: 39950.4,
    categoryPath: "  /beds/my-bed/  ",
    section: "  Beds  ",
  });

  assert.deepEqual(valid, {
    slug: "my-slug",
    name: "My Bed",
    price: 39950,
    categoryPath: "/beds/my-bed/",
    section: "Beds",
  });
});

test("parseStoredWishlistJson handles corrupt, invalid, or missing input safely", () => {
  assert.deepEqual(parseStoredWishlistJson(null), emptyWishlist());
  assert.deepEqual(parseStoredWishlistJson(""), emptyWishlist());
  assert.deepEqual(parseStoredWishlistJson("not json"), emptyWishlist());
  assert.deepEqual(parseStoredWishlistJson("{}"), emptyWishlist());
  assert.deepEqual(parseStoredWishlistJson('{"version": 999, "items": []}'), emptyWishlist());
  assert.deepEqual(parseStoredWishlistJson('{"version": 1, "items": "not-array"}'), emptyWishlist());
});

test("parseStoredWishlistJson deserializes valid data and deduplicates items", () => {
  const json = JSON.stringify({
    version: 1,
    items: [
      sampleItemA,
      { slug: "corrupted", name: 123 }, // invalid item, ignored
      sampleItemA, // duplicate, ignored
      sampleItemB,
    ],
  });

  const parsed = parseStoredWishlistJson(json);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].slug, sampleItemA.slug);
  assert.equal(parsed.items[1].slug, sampleItemB.slug);
});

test("addWishlistItem prepends new item and moves duplicate to top", () => {
  const initial = emptyWishlist();
  const withA = addWishlistItem(initial, sampleItemA);
  assert.equal(withA.items.length, 1);
  assert.equal(withA.items[0].slug, sampleItemA.slug);

  const withB = addWishlistItem(withA, sampleItemB);
  assert.equal(withB.items.length, 2);
  assert.equal(withB.items[0].slug, sampleItemB.slug);
  assert.equal(withB.items[1].slug, sampleItemA.slug);

  // Re-adding A moves it to the top
  const reAddedA = addWishlistItem(withB, sampleItemA);
  assert.equal(reAddedA.items.length, 2);
  assert.equal(reAddedA.items[0].slug, sampleItemA.slug);
  assert.equal(reAddedA.items[1].slug, sampleItemB.slug);
});

test("addWishlistItem rejects invalid items", () => {
  assert.throws(
    // @ts-expect-error testing runtime validation
    () => addWishlistItem(emptyWishlist(), { slug: "", name: "" }),
    WishlistModelError,
  );
});

test("removeWishlistItem removes item by slug and is idempotent", () => {
  let list = addWishlistItem(emptyWishlist(), sampleItemA);
  list = addWishlistItem(list, sampleItemB);
  assert.equal(list.items.length, 2);

  const afterRemoveA = removeWishlistItem(list, sampleItemA.slug);
  assert.equal(afterRemoveA.items.length, 1);
  assert.equal(afterRemoveA.items[0].slug, sampleItemB.slug);

  // Removing non-existent item returns identical instance
  const afterRemoveNonExistent = removeWishlistItem(afterRemoveA, "does-not-exist");
  assert.equal(afterRemoveNonExistent, afterRemoveA);
});

test("isItemSaved checks membership case-insensitively / trimmed", () => {
  const list = addWishlistItem(emptyWishlist(), sampleItemA);
  assert.equal(isItemSaved(list, sampleItemA.slug), true);
  assert.equal(isItemSaved(list, `  ${sampleItemA.slug}  `), true);
  assert.equal(isItemSaved(list, sampleItemB.slug), false);
});

test("toggleWishlistItem adds if absent, removes if present", () => {
  let list = emptyWishlist();

  // Toggle on
  list = toggleWishlistItem(list, sampleItemA);
  assert.equal(list.items.length, 1);
  assert.equal(isItemSaved(list, sampleItemA.slug), true);

  // Toggle off
  list = toggleWishlistItem(list, sampleItemA);
  assert.equal(list.items.length, 0);
  assert.equal(isItemSaved(list, sampleItemA.slug), false);

  // Toggle on again
  list = toggleWishlistItem(list, sampleItemA);
  assert.equal(list.items.length, 1);
  assert.equal(isItemSaved(list, sampleItemA.slug), true);
});

test("enforces MAX_WISHLIST_ITEMS cap", () => {
  let list = emptyWishlist();
  for (let i = 0; i < MAX_WISHLIST_ITEMS; i++) {
    list = addWishlistItem(list, {
      slug: `item-${i}`,
      name: `Product ${i}`,
      price: 10000,
      categoryPath: `/products/item-${i}/`,
    });
  }

  assert.equal(list.items.length, MAX_WISHLIST_ITEMS);

  assert.throws(
    () =>
      addWishlistItem(list, {
        slug: "overflow-item",
        name: "Overflow Product",
        price: 20000,
        categoryPath: "/products/overflow/",
      }),
    WishlistModelError,
  );
});
