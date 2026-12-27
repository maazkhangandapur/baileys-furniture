import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const sortingModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "catalogue", "sorting.ts"),
  ).href
);

const {
  CATEGORY_SORT_OPTIONS,
  CATEGORY_SORT_LABELS,
  parseCategorySort,
  sortCategoryProducts,
} = sortingModule;

test("CATEGORY_SORT_OPTIONS and LABELS are defined accurately", () => {
  assert.deepEqual(CATEGORY_SORT_OPTIONS, [
    "featured",
    "price-asc",
    "price-desc",
    "name-asc",
  ]);
  assert.equal(CATEGORY_SORT_LABELS.featured, "Featured");
  assert.equal(CATEGORY_SORT_LABELS["price-asc"], "Price: Low to High");
  assert.equal(CATEGORY_SORT_LABELS["price-desc"], "Price: High to Low");
  assert.equal(CATEGORY_SORT_LABELS["name-asc"], "Name: A to Z");
});

test("parseCategorySort safely defaults to 'featured'", () => {
  assert.equal(parseCategorySort(), "featured");
  assert.equal(parseCategorySort(undefined), "featured");
  assert.equal(parseCategorySort(null), "featured");
  assert.equal(parseCategorySort(""), "featured");
  assert.equal(parseCategorySort("   "), "featured");
  assert.equal(parseCategorySort("invalid-sort"), "featured");
  assert.equal(parseCategorySort("unknown"), "featured");
});

test("parseCategorySort parses valid options case-insensitively and handles array params", () => {
  assert.equal(parseCategorySort("featured"), "featured");
  assert.equal(parseCategorySort("price-asc"), "price-asc");
  assert.equal(parseCategorySort("price-desc"), "price-desc");
  assert.equal(parseCategorySort("name-asc"), "name-asc");

  // Case insensitive and trimming
  assert.equal(parseCategorySort("  PRICE-ASC  "), "price-asc");
  assert.equal(parseCategorySort("Price-Desc"), "price-desc");
  assert.equal(parseCategorySort("NAME-ASC"), "name-asc");

  // Array from searchParams
  assert.equal(parseCategorySort(["price-asc"]), "price-asc");
  assert.equal(parseCategorySort(["price-desc", "price-asc"]), "price-desc");
});

test("sortCategoryProducts preserves original order on 'featured' and is pure", () => {
  const original = [
    { name: "Windsor Bed", from_price_pence: 69900 },
    { name: "Balmoral Ottoman", from_price_pence: 49900 },
    { name: "Ascot Chesterfield", from_price_pence: 89900 },
  ];

  const sorted = sortCategoryProducts(original, "featured");

  assert.notEqual(sorted, original); // new array instance
  assert.deepEqual(sorted, original); // same order
  assert.equal(original[0].name, "Windsor Bed"); // input untouched
});

test("sortCategoryProducts sorts 'price-asc' with null prices at the end", () => {
  const items = [
    { name: "Oxford Bed", from_price_pence: 59900 },
    { name: "Free Headboard Sample", from_price_pence: null },
    { name: "Affordable Divan", from_price_pence: 29900 },
    { name: "Luxury Ottoman", from_price_pence: 99900 },
    { name: "Custom Quote Item", from_price_pence: undefined },
  ];

  const sorted = sortCategoryProducts(items, "price-asc");

  assert.deepEqual(
    sorted.map((i) => i.name),
    [
      "Affordable Divan",
      "Oxford Bed",
      "Luxury Ottoman",
      "Custom Quote Item",
      "Free Headboard Sample",
    ],
  );
});

test("sortCategoryProducts sorts 'price-desc' with null prices at the end", () => {
  const items = [
    { name: "Oxford Bed", from_price_pence: 59900 },
    { name: "Free Headboard Sample", from_price_pence: null },
    { name: "Affordable Divan", from_price_pence: 29900 },
    { name: "Luxury Ottoman", from_price_pence: 99900 },
  ];

  const sorted = sortCategoryProducts(items, "price-desc");

  assert.deepEqual(
    sorted.map((i) => i.name),
    [
      "Luxury Ottoman",
      "Oxford Bed",
      "Affordable Divan",
      "Free Headboard Sample",
    ],
  );
});

test("sortCategoryProducts sorts 'name-asc' alphabetically case-insensitively", () => {
  const items = [
    { name: "Windsor Sleigh Bed", from_price_pence: 50000 },
    { name: "ascot chesterfield", from_price_pence: 60000 },
    { name: "Cambridge Divan", from_price_pence: 30000 },
    { name: "Balmoral Ottoman", from_price_pence: 40000 },
  ];

  const sorted = sortCategoryProducts(items, "name-asc");

  assert.deepEqual(
    sorted.map((i) => i.name),
    [
      "ascot chesterfield",
      "Balmoral Ottoman",
      "Cambridge Divan",
      "Windsor Sleigh Bed",
    ],
  );
});

test("sortCategoryProducts works seamlessly with nested CategoryProductListItem structure", () => {
  const items = [
    {
      relation: { id: "rel-1" },
      product: { name: "Windsor Ottoman", from_price_pence: 75000 },
    },
    {
      relation: { id: "rel-2" },
      product: { name: "Ascot Wingback", from_price_pence: 45000 },
    },
    {
      relation: { id: "rel-3" },
      product: { name: "Kensington Divan", from_price_pence: 85000 },
    },
  ];

  const sortedPriceAsc = sortCategoryProducts(items, "price-asc");
  assert.deepEqual(
    sortedPriceAsc.map((i) => i.product.name),
    ["Ascot Wingback", "Windsor Ottoman", "Kensington Divan"],
  );

  const sortedPriceDesc = sortCategoryProducts(items, "price-desc");
  assert.deepEqual(
    sortedPriceDesc.map((i) => i.product.name),
    ["Kensington Divan", "Windsor Ottoman", "Ascot Wingback"],
  );

  const sortedNameAsc = sortCategoryProducts(items, "name-asc");
  assert.deepEqual(
    sortedNameAsc.map((i) => i.product.name),
    ["Ascot Wingback", "Kensington Divan", "Windsor Ottoman"],
  );
});

test("sortCategoryProducts also accepts objects with price and base_price fields", () => {
  const itemsWithPrice = [
    { name: "Item B", price: 200 },
    { name: "Item A", price: 100 },
  ];
  assert.deepEqual(
    sortCategoryProducts(itemsWithPrice, "price-asc").map((i) => i.name),
    ["Item A", "Item B"],
  );

  const itemsWithBasePrice = [
    { name: "Item Y", base_price: 500 },
    { name: "Item X", base_price: 250 },
  ];
  assert.deepEqual(
    sortCategoryProducts(itemsWithBasePrice, "price-asc").map((i) => i.name),
    ["Item X", "Item Y"],
  );
});

test("sortCategoryProducts breaks price ties by name ascending", () => {
  const items = [
    { name: "Zenith Bed", from_price_pence: 49900 },
    { name: "Alpha Bed", from_price_pence: 49900 },
    { name: "Beta Bed", from_price_pence: 49900 },
  ];

  const sorted = sortCategoryProducts(items, "price-asc");
  assert.deepEqual(
    sorted.map((i) => i.name),
    ["Alpha Bed", "Beta Bed", "Zenith Bed"],
  );
});
