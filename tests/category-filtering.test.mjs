import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const filteringModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "catalogue", "filtering.ts"),
  ).href
);

const sortingModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "catalogue", "sorting.ts"),
  ).href
);

const { sortCategoryProducts } = sortingModule;

const {
  PRODUCTS_PER_PAGE,
  parseCategoryPage,
  paginateCategoryProducts,
  parseCategoryFilters,
  buildCategoryFilterUrl,
  resolveCardPrice,
  buildProductCarryOverHref,
  computeCategoryFacets,
  filterCategoryProducts,
  formatSizeLabel,
  formatChairLabel,
  formatColourLabel,
  formatMaterialLabel,
  getColourSwatchBackground,
} = filteringModule;

// Sample fixtures for testing
function makeSampleItem({
  id = "prod-1",
  name = "Luxury Chesterfield Bed",
  sub = "Beds",
  canonical_path = "/beds/luxury-chesterfield-bed",
  from_price_pence = 29900,
  availability = "available",
  cod_eligible = true,
  priceTiers = [
    { id: "p1", price_key: "single", price_pence: 29900 },
    { id: "p2", price_key: "double", price_pence: 38900 },
    { id: "p3", price_key: "king_size", price_pence: 44900 },
  ],
  sizeKeys = ["single", "double", "king_size"],
  chairKeys = [],
  colourKeys = ["charcoal_grey", "silver"],
  materialKeys = ["plush_velvet"],
} = {}) {
  return {
    relation: {
      id: "rel-1",
      category_id: "cat-1",
      product_id: id,
      relation_code: "REL-1",
      relation_role: "PRIMARY",
      show_in_listing: true,
      launch_active: true,
      notes: null,
      created_at: "",
      updated_at: "",
    },
    product: {
      id,
      product_code: "BF-P001",
      section: "Beds",
      subcategory_collection: sub,
      name,
      slug: id,
      canonical_path,
      primary_category_id: "cat-1",
      h1: name,
      primary_keyword: name,
      secondary_keywords: [],
      seo_title: name,
      seo_title_length: 20,
      meta_description: name,
      meta_description_length: 50,
      short_description: "A luxury bed",
      full_description: "",
      key_features: [],
      confirmed_specs: {},
      raw_variants_addons: {},
      internal_link_targets: [],
      faq_prompts: [],
      technical_notes: null,
      source_url_1: null,
      source_url_2: null,
      seo_status: "PUBLISHED",
      content_risk: "LOW",
      pricing_basis: "Size-based",
      from_price_pence,
      pricing_notes: null,
      pricing_source_product_name: null,
      seo_qa_status: "PASSED",
      import_ready: true,
      availability,
      cod_eligible,
      created_at: "",
      updated_at: "",
    },
    priceTiers,
    sizeKeys,
    chairKeys,
    colourKeys,
    materialKeys,
  };
}

function makeDiningItem() {
  return makeSampleItem({
    id: "prod-dining-1",
    name: "Marble Dining Table",
    sub: "Dining Tables",
    canonical_path: "/dining/marble-dining-table",
    from_price_pence: 45000,
    priceTiers: [
      { id: "dp1", price_key: "2_seater", price_pence: 45000 },
      { id: "dp2", price_key: "4_seater", price_pence: 55000 },
      { id: "dp3", price_key: "6_seater", price_pence: 65000 },
    ],
    sizeKeys: [],
    chairKeys: ["2", "4", "6"],
    colourKeys: ["cream", "black"],
    materialKeys: [],
  });
}

test("parseCategoryFilters safely parses query parameters", () => {
  assert.deepEqual(parseCategoryFilters(undefined), {});
  assert.deepEqual(parseCategoryFilters({}), {});

  const parsed = parseCategoryFilters({
    sub: "Divan Beds",
    size: "DOUBLE",
    chairs: "4",
    colour: "Charcoal_Grey",
    material: "Plush_Velvet",
    minPrice: "100",
    maxPrice: "500",
    inStock: "true",
    cod: "1",
  });

  assert.equal(parsed.sub, "Divan Beds");
  assert.equal(parsed.size, "double");
  assert.equal(parsed.chairs, "4");
  assert.equal(parsed.colour, "charcoal_grey");
  assert.equal(parsed.material, "plush_velvet");
  assert.equal(parsed.minPrice, 100);
  assert.equal(parsed.maxPrice, 500);
  assert.equal(parsed.inStock, true);
  assert.equal(parsed.cod, true);
});

test("parseCategoryFilters handles array inputs and invalid numbers", () => {
  const parsed = parseCategoryFilters({
    size: ["king_size", "double"],
    minPrice: "invalid",
    maxPrice: "-50",
    inStock: "false",
  });

  assert.equal(parsed.size, "king_size");
  assert.equal(parsed.minPrice, undefined);
  assert.equal(parsed.maxPrice, undefined);
  assert.equal(parsed.inStock, undefined);
});

test("buildCategoryFilterUrl handles filter merging, deletions, and sort preservation", () => {
  const url1 = buildCategoryFilterUrl("/beds/", { size: "double" }, "price-asc", {
    colour: "black",
  });
  assert.equal(url1, "/beds/?size=double&colour=black&sort=price-asc");

  // Deleting a filter
  const url2 = buildCategoryFilterUrl("/beds/", { size: "double", colour: "black" }, "price-asc", {
    size: null,
  });
  assert.equal(url2, "/beds/?colour=black&sort=price-asc");

  // Resetting to empty
  const url3 = buildCategoryFilterUrl("/beds/", { size: "double" }, "featured", {
    size: null,
  });
  assert.equal(url3, "/beds/");
});

test("resolveCardPrice returns exact tier price on size or chair filter and falls back to from_price", () => {
  const bedItem = makeSampleItem();

  // No filter: "From" price
  const fromPrice = resolveCardPrice(bedItem, {});
  assert.equal(fromPrice.isExact, false);
  assert.equal(fromPrice.pricePence, 29900);
  assert.equal(fromPrice.label, "From");

  // Size filter: exact tier price
  const doublePrice = resolveCardPrice(bedItem, { size: "double" });
  assert.equal(doublePrice.isExact, true);
  assert.equal(doublePrice.pricePence, 38900);
  assert.equal(doublePrice.label, "Double");

  // Unknown size falls back to "From"
  const unknownPrice = resolveCardPrice(bedItem, { size: "super_king" });
  assert.equal(unknownPrice.isExact, false);
  assert.equal(unknownPrice.pricePence, 29900);

  // Dining table chair count filter: exact tier price
  const diningItem = makeDiningItem();
  const chairPrice = resolveCardPrice(diningItem, { chairs: "4" });
  assert.equal(chairPrice.isExact, true);
  assert.equal(chairPrice.pricePence, 55000);
  assert.equal(chairPrice.label, "4 Seater");
});

test("buildProductCarryOverHref attaches variant searchParams to PDP href", () => {
  const canonical = "/beds/luxury-chesterfield-bed";

  assert.equal(buildProductCarryOverHref(canonical), canonical);
  assert.equal(buildProductCarryOverHref(canonical, {}), canonical);

  const hrefWithSize = buildProductCarryOverHref(canonical, { size: "double" });
  assert.equal(hrefWithSize, "/beds/luxury-chesterfield-bed?size=double");

  const hrefWithMulti = buildProductCarryOverHref(canonical, {
    size: "king_size",
    colour: "silver",
    material: "plush_velvet",
  });
  assert.equal(
    hrefWithMulti,
    "/beds/luxury-chesterfield-bed?size=king_size&colour=silver&material=plush_velvet",
  );
});

test("computeCategoryFacets computes available options and counts accurately", () => {
  const item1 = makeSampleItem({ id: "p1", sub: "Chesterfield Beds", availability: "available", cod_eligible: true });
  const item2 = makeSampleItem({ id: "p2", sub: "Divan Beds", availability: "out_of_stock", cod_eligible: false, colourKeys: ["silver", "black"] });
  const dining = makeDiningItem();

  const facets = computeCategoryFacets([item1, item2, dining]);

  // Subcategories: Chesterfield Beds (1), Divan Beds (1), Dining Tables (1)
  assert.equal(facets.subcategories.length, 3);
  assert.equal(facets.totalCount, 3);
  assert.equal(facets.inStockCount, 2); // item1 and dining
  assert.equal(facets.codCount, 2); // item1 and dining

  // Sizes in standard order: single, double, king_size
  assert.deepEqual(
    facets.sizes.map((s) => s.value),
    ["single", "double", "king_size"],
  );

  // Chairs: 2, 4, 6
  assert.deepEqual(
    facets.chairs.map((c) => c.value),
    ["2", "4", "6"],
  );

  // Price bounds
  assert.equal(facets.priceBounds.minPence, 29900);
  assert.equal(facets.priceBounds.maxPence, 65000);
});

test("computeCategoryFacets omits subcategories facet when there is only 1 unique subcategory", () => {
  const item1 = makeSampleItem({ id: "p1", sub: "Beds" });
  const item2 = makeSampleItem({ id: "p2", sub: "Beds" });

  const facets = computeCategoryFacets([item1, item2]);
  assert.equal(facets.subcategories.length, 0);
});

test("filterCategoryProducts correctly filters items and attaches resolved_price_pence", () => {
  const bed1 = makeSampleItem({
    id: "bed-1",
    name: "Double Plush Bed",
    sub: "Divan Beds",
    sizeKeys: ["double", "king_size"],
    colourKeys: ["charcoal_grey"],
    materialKeys: ["plush_velvet"],
    availability: "available",
    cod_eligible: true,
  });

  const bed2 = makeSampleItem({
    id: "bed-2",
    name: "Single Linen Bed",
    sub: "Ottoman Beds",
    sizeKeys: ["single"],
    colourKeys: ["beige"],
    materialKeys: ["linen"],
    availability: "out_of_stock",
    cod_eligible: false,
  });

  const all = [bed1, bed2];

  // Filter by size
  const filteredBySize = filterCategoryProducts(all, { size: "double" });
  assert.equal(filteredBySize.length, 1);
  assert.equal(filteredBySize[0].product.id, "bed-1");
  assert.equal(filteredBySize[0].resolved_price_pence, 38900);

  // Filter by colour
  const filteredByColour = filterCategoryProducts(all, { colour: "beige" });
  assert.equal(filteredByColour.length, 1);
  assert.equal(filteredByColour[0].product.id, "bed-2");

  // Filter by material
  const filteredByMat = filterCategoryProducts(all, { material: "plush_velvet" });
  assert.equal(filteredByMat.length, 1);
  assert.equal(filteredByMat[0].product.id, "bed-1");

  // Filter by inStock
  const inStockOnly = filterCategoryProducts(all, { inStock: true });
  assert.equal(inStockOnly.length, 1);
  assert.equal(inStockOnly[0].product.id, "bed-1");

  // Filter by price range (£300 to £400) against resolved price (£389.00)
  const inPriceRange = filterCategoryProducts(all, { size: "double", minPrice: 300, maxPrice: 400 });
  assert.equal(inPriceRange.length, 1);

  const outOfPriceRange = filterCategoryProducts(all, { size: "double", minPrice: 400 });
  assert.equal(outOfPriceRange.length, 0);
});

test("helpers format labels and swatches properly", () => {
  assert.equal(formatSizeLabel("small_double"), "Small Double");
  assert.equal(formatSizeLabel("king_size"), "King Size");
  assert.equal(formatChairLabel("4"), "4 Chairs");
  assert.equal(formatColourLabel("charcoal_grey"), "Charcoal Grey");
  assert.equal(formatMaterialLabel("plush_velvet"), "Plush Velvet");
  assert.equal(getColourSwatchBackground("black"), "#1C1C1E");
  assert.equal(getColourSwatchBackground("charcoal_grey"), "#3A3D40");
});

test("sortCategoryProducts respects resolved_price_pence when a variant filter is active", () => {
  // Bed A: base £200, Double £400
  // Bed B: base £250, Double £300
  const itemA = makeSampleItem({
    id: "pA",
    name: "Bed A",
    from_price_pence: 20000,
    priceTiers: [
      { id: "tA", price_key: "double", price_pence: 40000 },
    ],
    sizeKeys: ["double"],
  });

  const itemB = makeSampleItem({
    id: "pB",
    name: "Bed B",
    from_price_pence: 25000,
    priceTiers: [
      { id: "tB", price_key: "double", price_pence: 30000 },
    ],
    sizeKeys: ["double"],
  });

  // Without size filter: Bed A (£200) < Bed B (£250) on price-asc
  const defaultFiltered = filterCategoryProducts([itemA, itemB], {});
  const sortedDefault = sortCategoryProducts(defaultFiltered, "price-asc");
  assert.equal(sortedDefault[0].product.name, "Bed A");
  assert.equal(sortedDefault[1].product.name, "Bed B");

  // With size="double" filter: Bed B (£300) < Bed A (£400) on price-asc
  const doubleFiltered = filterCategoryProducts([itemA, itemB], { size: "double" });
  assert.equal(doubleFiltered[0].resolved_price_pence, 40000);
  assert.equal(doubleFiltered[1].resolved_price_pence, 30000);

  const sortedDouble = sortCategoryProducts(doubleFiltered, "price-asc");
  assert.equal(sortedDouble[0].product.name, "Bed B");
  assert.equal(sortedDouble[1].product.name, "Bed A");
});

test("parseCategoryPage parses valid page numbers and defaults to 1", () => {
  assert.equal(parseCategoryPage(undefined), 1);
  assert.equal(parseCategoryPage(null), 1);
  assert.equal(parseCategoryPage({}), 1);
  assert.equal(parseCategoryPage({ page: "2" }), 2);
  assert.equal(parseCategoryPage({ page: "10" }), 10);
  assert.equal(parseCategoryPage(new URLSearchParams("page=3")), 3);
  assert.equal(parseCategoryPage("page=4"), 4);

  // Invalid or non-positive values safely default to 1
  assert.equal(parseCategoryPage({ page: "0" }), 1);
  assert.equal(parseCategoryPage({ page: "-5" }), 1);
  assert.equal(parseCategoryPage({ page: "abc" }), 1);
  assert.equal(parseCategoryPage({ page: "" }), 1);
  assert.equal(parseCategoryPage({ page: ["5", "2"] }), 5);
});

test("paginateCategoryProducts slices items, computes bounds, and clamps out-of-range pages", () => {
  assert.equal(PRODUCTS_PER_PAGE, 12);

  // Create 25 dummy items
  const items = Array.from({ length: 25 }, (_, i) => ({ id: `item-${i + 1}` }));

  // Page 1 (items 1–12 of 25)
  const p1 = paginateCategoryProducts(items, 1, 12);
  assert.equal(p1.currentPage, 1);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.totalItems, 25);
  assert.equal(p1.startIndex, 1);
  assert.equal(p1.endIndex, 12);
  assert.equal(p1.items.length, 12);
  assert.equal(p1.items[0].id, "item-1");
  assert.equal(p1.items[11].id, "item-12");

  // Page 2 (items 13–24 of 25)
  const p2 = paginateCategoryProducts(items, 2, 12);
  assert.equal(p2.currentPage, 2);
  assert.equal(p2.totalPages, 3);
  assert.equal(p2.startIndex, 13);
  assert.equal(p2.endIndex, 24);
  assert.equal(p2.items.length, 12);
  assert.equal(p2.items[0].id, "item-13");
  assert.equal(p2.items[11].id, "item-24");

  // Page 3 (item 25 of 25)
  const p3 = paginateCategoryProducts(items, 3, 12);
  assert.equal(p3.currentPage, 3);
  assert.equal(p3.totalPages, 3);
  assert.equal(p3.startIndex, 25);
  assert.equal(p3.endIndex, 25);
  assert.equal(p3.items.length, 1);
  assert.equal(p3.items[0].id, "item-25");

  // Out-of-range clamping: page 999 clamps to page 3
  const pClampedHigh = paginateCategoryProducts(items, 999, 12);
  assert.equal(pClampedHigh.currentPage, 3);
  assert.equal(pClampedHigh.items.length, 1);
  assert.equal(pClampedHigh.startIndex, 25);
  assert.equal(pClampedHigh.endIndex, 25);

  // Out-of-range clamping: page 0 and negative clamp to page 1
  const pClampedLow = paginateCategoryProducts(items, 0, 12);
  assert.equal(pClampedLow.currentPage, 1);
  assert.equal(pClampedLow.startIndex, 1);
  assert.equal(pClampedLow.endIndex, 12);

  // Empty items edge-case
  const pEmpty = paginateCategoryProducts([], 1, 12);
  assert.equal(pEmpty.currentPage, 1);
  assert.equal(pEmpty.totalPages, 1);
  assert.equal(pEmpty.totalItems, 0);
  assert.equal(pEmpty.startIndex, 0);
  assert.equal(pEmpty.endIndex, 0);
  assert.equal(pEmpty.items.length, 0);
});

test("buildCategoryFilterUrl handles pagination and resets page on filter/sort changes", () => {
  // Navigating to page 2 preserves active filters and sort
  const urlPage2 = buildCategoryFilterUrl("/beds/", { size: "double" }, "price-asc", {
    page: 2,
  });
  assert.equal(urlPage2, "/beds/?size=double&sort=price-asc&page=2");

  // Navigating to page 1 omits page parameter for clean canonical URL
  const urlPage1 = buildCategoryFilterUrl("/beds/", { size: "double" }, "price-asc", {
    page: 1,
  });
  assert.equal(urlPage1, "/beds/?size=double&sort=price-asc");

  // Changing any filter automatically drops page (resets to Page 1)
  const urlFilterChange = buildCategoryFilterUrl(
    "/beds/",
    { size: "double" },
    "price-asc",
    { colour: "charcoal_grey" },
    2,
  );
  assert.equal(
    urlFilterChange,
    "/beds/?size=double&colour=charcoal_grey&sort=price-asc",
  );

  // Changing sort automatically drops page (resets to Page 1)
  const urlSortChange = buildCategoryFilterUrl(
    "/beds/",
    { size: "double" },
    "featured",
    { sort: "price-desc" },
    3,
  );
  assert.equal(urlSortChange, "/beds/?size=double&sort=price-desc");

  // Deleting a filter automatically drops page (resets to Page 1)
  const urlDeleteFilter = buildCategoryFilterUrl(
    "/beds/",
    { size: "double", colour: "black" },
    undefined,
    { size: null },
    2,
  );
  assert.equal(urlDeleteFilter, "/beds/?colour=black");
});
