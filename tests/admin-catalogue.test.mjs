import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const catalogueContractModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "catalogue-contract.ts"),
  ).href
);

const {
  calculateSyncedProductPrices,
  computeMinFromPricePence,
  formatPenceToPounds,
  formatPriceKeyLabel,
  parsePoundsToPence,
  validateBedAddonPriceInput,
  validateMaterialAdjustmentInput,
  validateProductTierPricesInput,
  validateProductUpdateInput,
  validateWardrobeAddonPriceInput,
} = catalogueContractModule;



test("parsePoundsToPence converts GBP amounts to integer pence safely", () => {
  assert.equal(parsePoundsToPence(499), 49900);
  assert.equal(parsePoundsToPence(499.0), 49900);
  assert.equal(parsePoundsToPence(29.99), 2999);
  assert.equal(parsePoundsToPence(0), 0);

  // String formats with and without pound sign
  assert.equal(parsePoundsToPence("499.00"), 49900);
  assert.equal(parsePoundsToPence("499"), 49900);
  assert.equal(parsePoundsToPence("£499.00"), 49900);
  assert.equal(parsePoundsToPence(" £349.50 "), 34950);
  assert.equal(parsePoundsToPence("0.00"), 0);

  // Invalid formats throw descriptive errors
  assert.throws(() => parsePoundsToPence(-10), /Price must be a non-negative number/);
  assert.throws(() => parsePoundsToPence("abc"), /Price must be a valid GBP amount/);
  assert.throws(() => parsePoundsToPence("-50.00"), /Price must be a valid GBP amount/);
  assert.throws(() => parsePoundsToPence("12.345"), /Price must be a valid GBP amount/);
});

test("formatPenceToPounds formats integer pence to standard 2-decimal string", () => {
  assert.equal(formatPenceToPounds(49900), "499.00");
  assert.equal(formatPenceToPounds(2999), "29.99");
  assert.equal(formatPenceToPounds(0), "0.00");
  assert.equal(formatPenceToPounds(50), "0.50");
  assert.equal(formatPenceToPounds(5), "0.05");

  // Invalid inputs safely default to "0.00"
  assert.equal(formatPenceToPounds(-1), "0.00");
  assert.equal(formatPenceToPounds(NaN), "0.00");
});

test("validateProductUpdateInput validates and normalizes payload", () => {
  const validPayload = {
    productId: "90000000-0000-4000-8000-000000000001",
    availability: "available",
    cod_eligible: true,
    from_price_pence: 49900,
  };

  const result = validateProductUpdateInput(validPayload);
  assert.deepEqual(result, validPayload);

  // Out of stock and COD false
  const outOfStockPayload = {
    productId: "90000000-0000-4000-8000-000000000002",
    availability: "out_of_stock",
    cod_eligible: false,
    from_price_pence: 0,
  };
  const result2 = validateProductUpdateInput(outOfStockPayload);
  assert.deepEqual(result2, outOfStockPayload);

  // Rejects invalid product ID
  assert.throws(
    () => validateProductUpdateInput({ ...validPayload, productId: "not-a-uuid" }),
    /Invalid or missing product ID/,
  );
  assert.throws(
    () => validateProductUpdateInput({ ...validPayload, productId: "" }),
    /Invalid or missing product ID/,
  );

  // Rejects invalid availability
  assert.throws(
    () => validateProductUpdateInput({ ...validPayload, availability: "in_stock" }),
    /Availability must be either 'available' or 'out_of_stock'/,
  );
  assert.throws(
    () => validateProductUpdateInput({ ...validPayload, availability: "pending" }),
    /Availability must be either 'available' or 'out_of_stock'/,
  );

  // Rejects non-boolean cod_eligible
  assert.throws(
    () => validateProductUpdateInput({ ...validPayload, cod_eligible: "yes" }),
    /COD eligibility must be a boolean/,
  );

  // Rejects negative or non-integer pence
  assert.throws(
    () => validateProductUpdateInput({ ...validPayload, from_price_pence: -100 }),
    /Base price must be a non-negative integer in pence/,
  );
  assert.throws(
    () => validateProductUpdateInput({ ...validPayload, from_price_pence: 49.99 }),
    /Base price must be a non-negative integer in pence/,
  );
});

test("admin routes, stability fixes, and navigation contracts match specifications", async () => {
  const [adminRootSource, adminHeaderSource, loadingSource, cataloguePageSource, actionsSource] =
    await Promise.all([
      readFile(path.join(repositoryRoot, "src", "app", "admin", "page.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "components", "admin", "admin-header.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "app", "admin", "loading.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "app", "admin", "catalogue", "page.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "app", "admin", "catalogue", "actions.ts"), "utf8"),
    ]);

  // Admin root redirects to /admin/orders/
  assert.match(adminRootSource, /redirect\(\"\/admin\/orders\/\"\)/);

  // AdminHeader includes catalogue tab and type
  assert.match(adminHeaderSource, /activeTab:\s*\"orders\"\s*\|\s*\"delivery-zones\"\s*\|\s*\"catalogue\"/);
  assert.match(adminHeaderSource, /href=\"\/admin\/catalogue\/\"/);

  // Loading skeleton exists
  assert.match(loadingSource, /animate-pulse/);
  assert.match(loadingSource, /#FAF7F2/);

  // Catalogue page checks auth and renders Catalogue dashboard
  assert.match(cataloguePageSource, /listProductsForOwner/);
  assert.match(cataloguePageSource, /activeTab=\"catalogue\"/);
  assert.match(cataloguePageSource, /CatalogueDashboard/);

  // Server actions export updateProductAction and invalidate tags & paths
  assert.match(actionsSource, /export async function updateProductAction/);
  assert.match(actionsSource, /updateTag\(CATALOGUE_CACHE_TAG\)/);
  assert.match(actionsSource, /updateTag\(productCacheTag\(product\.slug\)\)/);
  assert.match(actionsSource, /revalidatePath\(\"\/products\/\[slug\]\",\s*\"page\"\)/);
  assert.match(actionsSource, /revalidatePath\(product\.canonical_path,\s*\"page\"\)/);
  assert.match(actionsSource, /revalidatePath\(\"\/\[\.\.\.categoryPath\]\",\s*\"page\"\)/);
  assert.match(actionsSource, /revalidatePath\(\"\/admin\/catalogue\/\"\)/);
});

test("calculateSyncedProductPrices handles Case A (Base price) products", () => {
  const existingPrices = [
    {
      id: "price-row-1",
      price_key: "base",
      price_pence: 28000,
      from_price_pence: 28000,
    },
  ];

  const result = calculateSyncedProductPrices({
    pricingBasis: "Base price",
    currentProductFromPricePence: 28000,
    newFromPricePence: 30000,
    existingPrices,
  });

  assert.deepEqual(result, [
    {
      id: "price-row-1",
      price_pence: 30000,
      from_price_pence: 30000,
    },
  ]);
});

test("calculateSyncedProductPrices handles Case B (Size-based) products with positive delta", () => {
  const existingPrices = [
    {
      id: "price-single",
      price_key: "single",
      price_pence: 20000,
      from_price_pence: 20000,
    },
    {
      id: "price-double",
      price_key: "double",
      price_pence: 25000,
      from_price_pence: 20000,
    },
    {
      id: "price-king",
      price_key: "king_size",
      price_pence: 30000,
      from_price_pence: 20000,
    },
  ];

  const result = calculateSyncedProductPrices({
    pricingBasis: "Size-based",
    currentProductFromPricePence: 20000,
    newFromPricePence: 24000,
    existingPrices,
  });

  assert.deepEqual(result, [
    {
      id: "price-single",
      price_pence: 24000,
      from_price_pence: 24000,
    },
    {
      id: "price-double",
      price_pence: 29000,
      from_price_pence: 24000,
    },
    {
      id: "price-king",
      price_pence: 34000,
      from_price_pence: 24000,
    },
  ]);

  // Invariant verification: from_price_pence <= price_pence for all rows
  for (const item of result) {
    assert.ok(item.from_price_pence <= item.price_pence);
    assert.ok(item.from_price_pence >= 0);
  }
});

test("calculateSyncedProductPrices handles Case B with negative delta and clamps to prevent negative pence", () => {
  const existingPrices = [
    {
      id: "price-single",
      price_key: "single",
      price_pence: 10000,
      from_price_pence: 10000,
    },
    {
      id: "price-double",
      price_key: "double",
      price_pence: 25000,
      from_price_pence: 10000,
    },
  ];

  // Price drops by £150 (from £200 to £50)
  const result = calculateSyncedProductPrices({
    pricingBasis: "Size-based",
    currentProductFromPricePence: 20000,
    newFromPricePence: 5000,
    existingPrices,
  });

  // Single was £100 -> 10000 - 15000 = -5000, clamped to 0
  // Double was £250 -> 25000 - 15000 = 10000, from_price clamped to min(10000, 5000) = 5000
  assert.deepEqual(result, [
    {
      id: "price-single",
      price_pence: 0,
      from_price_pence: 0,
    },
    {
      id: "price-double",
      price_pence: 10000,
      from_price_pence: 5000,
    },
  ]);

  for (const item of result) {
    assert.ok(item.from_price_pence <= item.price_pence);
    assert.ok(item.from_price_pence >= 0);
  }
});

test("calculateSyncedProductPrices returns empty array when delta is 0 or existingPrices is empty", () => {
  const existingPrices = [
    {
      id: "price-single",
      price_key: "single",
      price_pence: 20000,
      from_price_pence: 20000,
    },
  ];

  // Case B no-op when delta is 0
  const resultNoDelta = calculateSyncedProductPrices({
    pricingBasis: "Size-based",
    currentProductFromPricePence: 20000,
    newFromPricePence: 20000,
    existingPrices,
  });
  assert.deepEqual(resultNoDelta, []);

  // Case A no-op when delta is 0 and prices already match
  const resultBaseNoDelta = calculateSyncedProductPrices({
    pricingBasis: "Base price",
    currentProductFromPricePence: 20000,
    newFromPricePence: 20000,
    existingPrices,
  });
  assert.deepEqual(resultBaseNoDelta, []);

  // Empty existingPrices returns []
  const resultEmpty = calculateSyncedProductPrices({
    pricingBasis: "Base price",
    currentProductFromPricePence: 20000,
    newFromPricePence: 25000,
    existingPrices: [],
  });
  assert.deepEqual(resultEmpty, []);
});

test("catalogue.server.ts synchronizes both public.products and public.product_prices", async () => {
  const serverSource = await readFile(
    path.join(repositoryRoot, "src", "lib", "admin", "catalogue.server.ts"),
    "utf8",
  );

  assert.match(serverSource, /backend\s*\.\s*from\(\"products\"\)/);
  assert.match(serverSource, /backend\s*\.\s*from\(\"product_prices\"\)/);
  assert.match(serverSource, /calculateSyncedProductPrices/);
  assert.match(serverSource, /export async function updateProductTierPricesForOwner/);
  assert.match(serverSource, /computeMinFromPricePence/);
});

test("formatPriceKeyLabel formats database price keys to British Heritage labels", () => {
  assert.equal(formatPriceKeyLabel("base"), "Base Price");
  assert.equal(formatPriceKeyLabel("single"), "Single");
  assert.equal(formatPriceKeyLabel("small_double"), "Small Double");
  assert.equal(formatPriceKeyLabel("double"), "Double");
  assert.equal(formatPriceKeyLabel("king_size"), "King Size");
  assert.equal(formatPriceKeyLabel("2_seater"), "2 Seater");
  assert.equal(formatPriceKeyLabel("4_seater"), "4 Seater");
  assert.equal(formatPriceKeyLabel("6_seater"), "6 Seater");
  assert.equal(formatPriceKeyLabel("super_king_size"), "Super King Size");
  assert.equal(formatPriceKeyLabel(""), "");
});

test("computeMinFromPricePence accurately identifies lowest price pence", () => {
  assert.equal(
    computeMinFromPricePence([
      { price_pence: 45000 },
      { price_pence: 28000 },
      { price_pence: 32000 },
    ]),
    28000,
  );
  assert.equal(
    computeMinFromPricePence([{ price_pence: 19900 }]),
    19900,
  );
  assert.throws(
    () => computeMinFromPricePence([]),
    /Cannot compute minimum price from an empty list of rows/,
  );
});

test("validateProductTierPricesInput validates productId and tier array", () => {
  const valid = {
    productId: "90000000-0000-4000-8000-000000000001",
    tierPrices: [
      { id: "10000000-0000-4000-8000-000000000001", price_pence: 28000 },
      { id: "10000000-0000-4000-8000-000000000002", price_pence: 32000 },
    ],
  };

  const parsed = validateProductTierPricesInput(valid);
  assert.deepEqual(parsed, valid);

  // Rejects invalid product ID
  assert.throws(
    () => validateProductTierPricesInput({ ...valid, productId: "bad-id" }),
    /Invalid or missing product ID/,
  );

  // Rejects empty tier prices array
  assert.throws(
    () => validateProductTierPricesInput({ productId: valid.productId, tierPrices: [] }),
    /Tier prices must be a non-empty array/,
  );

  // Rejects negative pence
  assert.throws(
    () =>
      validateProductTierPricesInput({
        productId: valid.productId,
        tierPrices: [{ id: "10000000-0000-4000-8000-000000000001", price_pence: -500 }],
      }),
    /Price must be a non-negative integer in pence/,
  );

  // Rejects non-UUID row ID
  assert.throws(
    () =>
      validateProductTierPricesInput({
        productId: valid.productId,
        tierPrices: [{ id: "not-a-uuid", price_pence: 25000 }],
      }),
    /Invalid or missing price row ID/,
  );
});

test("updateProductTierPricesAction and CatalogueDashboard integrate tier pricing", async () => {
  const [actionsSource, dashboardSource] = await Promise.all([
    readFile(path.join(repositoryRoot, "src", "app", "admin", "catalogue", "actions.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "admin", "catalogue-dashboard.tsx"), "utf8"),
  ]);

  // Action is exported and invalidates caches
  assert.match(actionsSource, /export async function updateProductTierPricesAction/);
  assert.match(actionsSource, /updateProductTierPricesForOwner/);

  // Dashboard integrates Manage Pricing button and modal
  assert.match(dashboardSource, /updateProductTierPricesAction/);
  assert.match(dashboardSource, /Manage Pricing/);
  assert.match(dashboardSource, /Save Size Prices/);
  assert.match(dashboardSource, /formatPriceKeyLabel/);
  assert.match(dashboardSource, /computeMinFromPricePence/);
});

test("validateBedAddonPriceInput validates ID and non-negative pence", () => {
  const valid = {
    id: "90000000-0000-4000-8000-000000000001",
    price_pence: 7000,
  };
  assert.deepEqual(validateBedAddonPriceInput(valid), valid);
  assert.deepEqual(validateBedAddonPriceInput({ ...valid, price_pence: 0 }), {
    ...valid,
    price_pence: 0,
  });

  assert.throws(
    () => validateBedAddonPriceInput({ id: "not-a-uuid", price_pence: 7000 }),
    /Invalid or missing bed add-on ID/,
  );
  assert.throws(
    () => validateBedAddonPriceInput({ id: valid.id, price_pence: -500 }),
    /Price must be a non-negative integer in pence/,
  );
  assert.throws(
    () => validateBedAddonPriceInput({ id: valid.id, price_pence: 50.5 }),
    /Price must be a non-negative integer in pence/,
  );
});

test("validateMaterialAdjustmentInput validates ID and non-negative pence", () => {
  const valid = {
    id: "90000000-0000-4000-8000-000000000002",
    adjustment_pence: 2000,
  };
  assert.deepEqual(validateMaterialAdjustmentInput(valid), valid);
  assert.deepEqual(
    validateMaterialAdjustmentInput({ ...valid, adjustment_pence: 0 }),
    { ...valid, adjustment_pence: 0 },
  );

  assert.throws(
    () => validateMaterialAdjustmentInput({ id: "invalid", adjustment_pence: 2000 }),
    /Invalid or missing adjustment ID/,
  );
  assert.throws(
    () => validateMaterialAdjustmentInput({ id: valid.id, adjustment_pence: -1 }),
    /Adjustment must be a non-negative integer in pence/,
  );
  assert.throws(
    () => validateMaterialAdjustmentInput({ id: valid.id, adjustment_pence: "abc" }),
    /Adjustment must be a non-negative integer in pence/,
  );
});

test("validateWardrobeAddonPriceInput validates ID and non-negative pence", () => {
  const valid = {
    id: "90000000-0000-4000-8000-000000000003",
    addon_price_pence: 8000,
  };
  assert.deepEqual(validateWardrobeAddonPriceInput(valid), valid);
  assert.deepEqual(
    validateWardrobeAddonPriceInput({ ...valid, addon_price_pence: 0 }),
    { ...valid, addon_price_pence: 0 },
  );

  assert.throws(
    () => validateWardrobeAddonPriceInput({ id: "invalid", addon_price_pence: 8000 }),
    /Invalid or missing wardrobe add-on ID/,
  );
  assert.throws(
    () => validateWardrobeAddonPriceInput({ id: valid.id, addon_price_pence: -100 }),
    /Price must be a non-negative integer in pence/,
  );
});

test("Unified Product-Centric Pricing Manager integrates per-product add-ons & fabrics", async () => {
  const [pageSource, actionsSource, serverSource, dashboardSource] =
    await Promise.all([
      readFile(
        path.join(repositoryRoot, "src", "app", "admin", "catalogue", "page.tsx"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "app", "admin", "catalogue", "actions.ts"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "lib", "admin", "catalogue.server.ts"),
        "utf8",
      ),
      readFile(
        path.join(
          repositoryRoot,
          "src",
          "components",
          "admin",
          "catalogue-dashboard.tsx",
        ),
        "utf8",
      ),
    ]);

  // Page fetches unified products
  assert.match(pageSource, /listProductsForOwner/);
  assert.match(pageSource, /products=\{products\}/);

  // Server exports query and update functions with loadProductSummaryById
  assert.match(serverSource, /export async function listProductsForOwner/);
  assert.match(serverSource, /export async function updateBedAddonPriceForOwner/);
  assert.match(serverSource, /export async function updateMaterialAdjustmentForOwner/);
  assert.match(serverSource, /export async function updateWardrobeAddonPriceForOwner/);
  assert.match(serverSource, /loadProductSummaryById/);

  // Actions export update actions and invalidate tags & paths
  assert.match(actionsSource, /export async function updateBedAddonPriceAction/);
  assert.match(actionsSource, /export async function updateMaterialAdjustmentAction/);
  assert.match(actionsSource, /export async function updateWardrobeAddonPriceAction/);
  assert.match(actionsSource, /updateTag\(CATALOGUE_CACHE_TAG\)/);
  assert.match(actionsSource, /revalidatePath\(\"\/products\/\[slug\]\",\s*\"page\"\)/);
  assert.match(actionsSource, /revalidatePath\(\"\/\[\.\.\.categoryPath\]\",\s*\"page\"\)/);

  // Dashboard integrates product-centric modal sections and read-only table base price
  assert.match(dashboardSource, /Manage Pricing/);
  assert.match(dashboardSource, /Standard base price/);
  assert.doesNotMatch(dashboardSource, /pricePounds/);
  assert.match(dashboardSource, /Applicable Bed Add-ons & Upgrades/);
  assert.match(dashboardSource, /Fabric & Material Surcharges/);
  assert.match(dashboardSource, /Companion Furniture Add-ons/);
  assert.match(dashboardSource, /updateBedAddonPriceAction/);
  assert.match(dashboardSource, /updateMaterialAdjustmentAction/);
  assert.match(dashboardSource, /updateWardrobeAddonPriceAction/);
});

test("Storefront header is hidden on /admin/** routes and uses shared navigation source", async () => {
  const [siteHeaderSource, navigationModule] = await Promise.all([
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "components",
        "layout",
        "site-header.tsx",
      ),
      "utf8",
    ),
    import(
      pathToFileURL(
        path.join(repositoryRoot, "src", "lib", "catalogue", "navigation.ts"),
      ).href
    ),
  ]);

  // SiteHeader guards against /admin routes so only AdminHeader is rendered
  assert.match(siteHeaderSource, /pathname\?\.startsWith\("\/admin"\)/);
  assert.match(siteHeaderSource, /return null/);

  // SiteHeader imports navigationCategories from single source of truth
  assert.match(
    siteHeaderSource,
    /navigationCategories[\s\S]*?from\s*["']@\/lib\/catalogue\/navigation["']/,
  );

  // Single source of truth exports 7 top-level categories
  const { navigationCategories, getStorefrontNavigationTree } =
    navigationModule;
  assert.ok(Array.isArray(navigationCategories));
  assert.equal(navigationCategories.length, 7);

  const topLevelNames = navigationCategories.map((c) => c.name);
  assert.deepEqual(topLevelNames, [
    "Beds",
    "Mattresses",
    "Wardrobes",
    "Sofas",
    "Sofa Beds",
    "Dining Tables",
    "Occasional Furniture",
  ]);

  const tree = getStorefrontNavigationTree();
  assert.equal(tree.length, 7);
});

test("Admin Catalogue Dashboard integrates shared category filter menu and in-place filtering", async () => {
  const [dashboardSource, serverSource, contractSource, pageSource] =
    await Promise.all([
      readFile(
        path.join(
          repositoryRoot,
          "src",
          "components",
          "admin",
          "catalogue-dashboard.tsx",
        ),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "lib", "admin", "catalogue.server.ts"),
        "utf8",
      ),
      readFile(
        path.join(
          repositoryRoot,
          "src",
          "lib",
          "admin",
          "catalogue-contract.ts",
        ),
        "utf8",
      ),
      readFile(
        path.join(
          repositoryRoot,
          "src",
          "app",
          "admin",
          "catalogue",
          "page.tsx",
        ),
        "utf8",
      ),
    ]);

  // Contract defines category_paths on AdminProductSummary
  assert.match(contractSource, /category_paths\?: string\[\]/);

  // Server queries categories and product_categories to populate category_paths including ancestors
  assert.match(serverSource, /product_categories/);
  assert.match(serverSource, /category_paths/);

  // Page passes navigationTree to CatalogueDashboard
  assert.match(
    pageSource,
    /getStorefrontNavigationTree/,
  );
  assert.match(
    pageSource,
    /navigationTree=\{getStorefrontNavigationTree\(\)\}/,
  );

  // Dashboard integrates category state, buttons, subcategory dropdowns, and in-place filter
  assert.match(dashboardSource, /selectedCategoryPath/);
  assert.match(dashboardSource, /openDropdownCategory/);
  assert.match(dashboardSource, />\s*All\s*</);
  assert.match(dashboardSource, /title="All Categories"/);
  assert.match(dashboardSource, /filterAdminCatalogueProducts\(/);
  assert.match(dashboardSource, /categoryPath:\s*selectedCategoryPath/);
  assert.match(contractSource, /paths\.includes\(filter\.categoryPath\)/);
  assert.match(dashboardSource, /Active Category Filter|Filtered Category/);
  assert.match(dashboardSource, /Clear category filter/);

  // Unified split-button pill styling
  assert.match(dashboardSource, /overflow-hidden rounded-lg border transition-colors/);
  assert.match(dashboardSource, /bg-\[#1A1816\] text-white border-\[#1A1816\] shadow-xs/);
  assert.match(dashboardSource, /border-white\/20/);
});

test("Material adjustment mutations are product-scoped, from_price_pence stays authoritative, and '/' + '/search/' revalidate", async () => {
  const [serverSource, actionsSource] = await Promise.all([
    readFile(
      path.join(repositoryRoot, "src", "lib", "admin", "catalogue.server.ts"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "admin", "catalogue", "actions.ts"),
      "utf8",
    ),
  ]);

  const materialBlockMatch = serverSource.match(
    /export async function updateMaterialAdjustmentForOwner[\s\S]*?return updated as AdminMaterialAdjustmentRow;/,
  );
  assert.ok(materialBlockMatch, "updateMaterialAdjustmentForOwner must exist");
  assert.match(materialBlockMatch[0], /\.eq\("id",\s*input\.id\)/);
  assert.match(materialBlockMatch[0], /product_id/);
  assert.doesNotMatch(
    materialBlockMatch[0],
    /\.eq\("material",[\s\S]*?\.eq\("size"/,
    "updateMaterialAdjustmentForOwner must not overwrite rows across other products",
  );

  assert.match(serverSource, /authoritativeFromPricePence/);
  assert.match(
    actionsSource,
    /updateMaterialAdjustmentAction[\s\S]*?productCacheTag\(row\.product_id\)/,
  );
  assert.match(
    actionsSource,
    /updateProductAction[\s\S]*?revalidatePath\("\/"\)[\s\S]*?revalidatePath\("\/search\/"\)/,
  );
  assert.match(
    actionsSource,
    /updateProductTierPricesAction[\s\S]*?revalidatePath\("\/"\)[\s\S]*?revalidatePath\("\/search\/"\)/,
  );
});



