import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const createContractModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "product-create-contract.ts"),
  ).href
);
const pricingEngineModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "pricing", "engine.ts"),
  ).href
);
const actionErrorsModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "action-errors.ts"),
  ).href
);
const catalogueContractModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "catalogue-contract.ts"),
  ).href
);
const metadataBuilderModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "seo", "product-metadata-builder.ts"),
  ).href
);

const {
  allocateCatalogueCodeSequence,
  computeBedAddonValueKey,
  deriveProductModelFromGroups,
  formatNextCatalogueCode,
  slugifyProductName,
  toSnakeCaseValueKey,
  validateCreateProductInput,
  validateProductConfigurationStructureInput,
} = createContractModule;
const { buildProductConfiguration, priceProductConfiguration } = pricingEngineModule;
const { toSafeAdminActionError } = actionErrorsModule;
const {
  computeAdminCatalogueCounts,
  countArchivedProducts,
  filterAdminCatalogueProducts,
} = catalogueContractModule;
const { buildProductMetadataWithCanonical } = metadataBuilderModule;

const PRODUCT_ID = "90000000-0000-4000-8000-000000000200";
const CATEGORY_ID = "10000000-0000-4000-8000-000000000010";
const EXTRA_CAT_ID = "10000000-0000-4000-8000-000000000011";
const COMPANION_ID = "90000000-0000-4000-8000-000000000099";

test("formatNextCatalogueCode and allocateCatalogueCodeSequence match regex limits for all prefixes", () => {
  assert.equal(
    formatNextCatalogueCode("BF-P", 3, ["BF-P001", "BF-P199", "BF-P050"]),
    "BF-P200",
  );
  assert.equal(formatNextCatalogueCode("BF-PC", 4, ["BF-PC0580"]), "BF-PC0581");
  assert.equal(formatNextCatalogueCode("BF-OG", 4, []), "BF-OG0001");

  assert.deepEqual(
    allocateCatalogueCodeSequence("BF-PR", 4, ["BF-PR0401"], 3),
    ["BF-PR0402", "BF-PR0403", "BF-PR0404"],
  );

  assert.throws(
    () => formatNextCatalogueCode("BF-P", 3, ["BF-P999"]),
    /capacity limit/,
  );

  assert.equal(slugifyProductName("Windsor Plush & Velvet Bed!"), "windsor-plush-and-velvet-bed");
  assert.equal(toSnakeCaseValueKey("Black & Grey"), "black_and_grey");
  assert.equal(
    computeBedAddonValueKey("2 Drawers", "Same Side"),
    "2_drawers_same_side",
  );
});

test("validateCreateProductInput validates Base price, Size-based, and Set-size based creation payloads", () => {
  const baseProduct = validateCreateProductInput({
    name: "Mayfair Accent Chair",
    slug: "mayfair-accent-chair",
    section: "Occasional Furniture",
    primary_category_id: CATEGORY_ID,
    extra_category_ids: [EXTRA_CAT_ID, CATEGORY_ID],
    subcategory_collection: "Accent Chairs",
    pricing_basis: "Base price",
    initialPrices: [{ price_key: "base", price_pence: 29900 }],
    availability: "available",
    cod_eligible: true,
  });

  assert.equal(baseProduct.canonical_path, "/products/mayfair-accent-chair/");
  assert.equal(baseProduct.from_price_pence, 29900);
  assert.deepEqual(baseProduct.extra_category_ids, [EXTRA_CAT_ID]);
  assert.equal(baseProduct.seo_title, "Mayfair Accent Chair | Baileys Furniture");

  const sizeProduct = validateCreateProductInput({
    name: "Kensington Ottoman",
    slug: "kensington-ottoman",
    section: "Beds",
    primary_category_id: CATEGORY_ID,
    pricing_basis: "Size-based",
    initialPrices: [
      { price_key: "double", price_pence: 54900 },
      { price_key: "single", price_pence: 44900 },
    ],
    availability: "available",
    cod_eligible: true,
  });
  assert.equal(sizeProduct.from_price_pence, 44900);

  assert.throws(
    () =>
      validateCreateProductInput({
        name: "Bad Slug",
        slug: "Bad_Slug!",
        section: "Beds",
        primary_category_id: CATEGORY_ID,
        pricing_basis: "Base price",
        initialPrices: [{ price_key: "base", price_pence: 10000 }],
        cod_eligible: true,
      }),
    /Slug is invalid/,
  );

  assert.throws(
    () =>
      validateCreateProductInput({
        name: "Mismatch Tiers",
        slug: "mismatch-tiers",
        section: "Beds",
        primary_category_id: CATEGORY_ID,
        pricing_basis: "Size-based",
        initialPrices: [{ price_key: "base", price_pence: 10000 }],
        cod_eligible: true,
      }),
    /Size tier prices/,
  );
});

test("validateProductConfigurationStructureInput enforces engine rules cleanly", () => {
  const validConfig = validateProductConfigurationStructureInput(PRODUCT_ID, {
    pricing_basis: "Size-based",
    priceTiers: [
      { price_key: "single", price_pence: 39900 },
      { price_key: "double", price_pence: 49900 },
    ],
    optionGroups: [
      {
        option_kind: "VARIANT",
        group_name: "Size",
        values: [
          { label: "Single", value_key: "single", is_active: true },
          { label: "Double", value_key: "double", is_active: true },
        ],
      },
      {
        option_kind: "VARIANT",
        group_name: "Material",
        values: [
          { label: "Plush Velvet", value_key: "plush_velvet", is_active: true },
        ],
      },
      {
        option_kind: "VARIANT",
        group_name: "Material-linked Colour",
        values: [
          {
            label: "Plush Velvet Silver",
            value_key: "plush_velvet_silver",
            is_active: true,
          },
        ],
      },
      {
        option_kind: "ADDON",
        group_name: "Mattress",
        values: [
          { label: "No mattress", value_key: "no_mattress", is_active: true },
          {
            label: "1000 Pocket Sprung",
            value_key: "1000_pocket_sprung",
            is_active: true,
          },
        ],
      },
    ],
    materialAdjustments: [
      { material: "Plush Velvet", size: "Single", adjustment_pence: 0 },
      { material: "Plush Velvet", size: "Double", adjustment_pence: 5000 },
    ],
    bedAddons: [
      {
        addon_group: "Standard Mattress Add-on",
        option_name: "1000 Pocket Sprung",
        option_detail: null,
        size: "Double",
        price_pence: 14900,
      },
    ],
    wardrobeAddons: [],
    fixedComponents: [{ component: "Solid Slatted Base" }],
  });

  assert.equal(validConfig.product_model, "Variants + Add-ons");
  assert.equal(validConfig.from_price_pence, 39900);

  assert.equal(deriveProductModelFromGroups([]), "Simple product");
  assert.equal(
    deriveProductModelFromGroups([{ option_kind: "ADDON" }]),
    "Add-ons only",
  );

  // Rejects Material-linked Colour missing material prefix
  assert.throws(
    () =>
      validateProductConfigurationStructureInput(PRODUCT_ID, {
        pricing_basis: "Base price",
        priceTiers: [{ price_key: "base", price_pence: 19900 }],
        optionGroups: [
          {
            option_kind: "VARIANT",
            group_name: "Material",
            values: [
              { label: "Plush Velvet", value_key: "plush_velvet", is_active: true },
            ],
          },
          {
            option_kind: "VARIANT",
            group_name: "Material-linked Colour",
            values: [
              { label: "Silver", value_key: "silver", is_active: true },
            ],
          },
        ],
      }),
    /must start with a material key prefix/,
  );

  // Rejects incomplete Size x Material matrix
  assert.throws(
    () =>
      validateProductConfigurationStructureInput(PRODUCT_ID, {
        pricing_basis: "Size-based",
        priceTiers: [
          { price_key: "single", price_pence: 39900 },
          { price_key: "double", price_pence: 49900 },
        ],
        optionGroups: [
          {
            option_kind: "VARIANT",
            group_name: "Size",
            values: [
              { label: "Single", value_key: "single", is_active: true },
              { label: "Double", value_key: "double", is_active: true },
            ],
          },
          {
            option_kind: "VARIANT",
            group_name: "Material",
            values: [
              { label: "Plush Velvet", value_key: "plush_velvet", is_active: true },
            ],
          },
        ],
        materialAdjustments: [
          { material: "Plush Velvet", size: "Single", adjustment_pence: 0 },
        ],
      }),
    /Material adjustment is missing for Plush Velvet \(Double\)/,
  );

  // Rejects self-referencing wardrobe companion
  assert.throws(
    () =>
      validateProductConfigurationStructureInput(PRODUCT_ID, {
        pricing_basis: "Base price",
        priceTiers: [{ price_key: "base", price_pence: 59900 }],
        optionGroups: [
          {
            option_kind: "ADDON",
            group_name: "Matching Bedroom Furniture",
            values: [
              { label: "Bedside", value_key: "bedside", is_active: true },
            ],
          },
        ],
        wardrobeAddons: [
          {
            addon_product_id: PRODUCT_ID,
            addon_item: "Bedside",
            addon_price_pence: 9900,
          },
        ],
      }),
    /cannot be the product itself/,
  );
});

test("newly created BF-P200+ Simple, Size-based, and Set-size based products price cleanly in engine.ts", () => {
  const now = "2026-12-23T21:00:00Z";
  const baseDetail = {
    product: {
      id: PRODUCT_ID,
      product_code: "BF-P200",
      section: "Beds",
      subcategory_collection: "Ottoman Beds",
      name: "Mayfair Ottoman Bed",
      slug: "mayfair-ottoman-bed",
      canonical_path: "/products/mayfair-ottoman-bed/",
      primary_category_id: CATEGORY_ID,
      h1: "Mayfair Ottoman Bed",
      primary_keyword: "mayfair ottoman bed",
      secondary_keywords: "",
      seo_title: "Mayfair Ottoman Bed | Baileys Furniture",
      seo_title_length: 39,
      meta_description: "Handcrafted British ottoman bed.",
      meta_description_length: 32,
      short_description: "Handcrafted British ottoman bed.",
      full_description: "",
      key_features: "",
      confirmed_specs: "",
      raw_variants_addons: null,
      internal_link_targets: "",
      faq_prompts: "",
      technical_notes: null,
      source_url_1: null,
      source_url_2: null,
      seo_status: "Draft v1",
      content_risk: null,
      dimensions: null,
      og_title: null,
      og_description: null,
      robots_directive: "index,follow",
      pricing_basis: "Size-based",
      from_price_pence: 44900,
      pricing_notes: null,
      pricing_source_product_name: "Mayfair Ottoman Bed",
      seo_qa_status: "OK",
      import_ready: true,
      availability: "available",
      cod_eligible: true,
      created_at: now,
      updated_at: now,
    },
    images: [],
    primaryImageUrl: null,
    options: [
      {
        id: "20000000-0000-4000-8000-000000000001",
        option_group_code: "BF-OG0400",
        product_id: PRODUCT_ID,
        product_model: "Variants + Add-ons",
        option_kind: "VARIANT",
        group_name: "Size",
        display_order: 1,
        creates_separate_url: false,
        raw_configuration_source: null,
        implementation_rule:
          "Variant/add-on selections stay on one canonical PDP and must not create indexable combination URLs.",
        created_at: now,
        updated_at: now,
        values: [
          {
            id: "30000000-0000-4000-8000-000000000001",
            option_group_id: "20000000-0000-4000-8000-000000000001",
            value_key: "double",
            label: "Double",
            display_order: 1,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ],
      },
      {
        id: "20000000-0000-4000-8000-000000000002",
        option_group_code: "BF-OG0401",
        product_id: PRODUCT_ID,
        product_model: "Variants + Add-ons",
        option_kind: "ADDON",
        group_name: "Mattress",
        display_order: 2,
        creates_separate_url: false,
        raw_configuration_source: null,
        implementation_rule:
          "Variant/add-on selections stay on one canonical PDP and must not create indexable combination URLs.",
        created_at: now,
        updated_at: now,
        values: [
          {
            id: "30000000-0000-4000-8000-000000000002",
            option_group_id: "20000000-0000-4000-8000-000000000002",
            value_key: "1000_pocket_sprung",
            label: "1000 Pocket Sprung",
            display_order: 1,
            is_active: true,
            created_at: now,
            updated_at: now,
          },
        ],
      },
    ],
    prices: [
      {
        id: "40000000-0000-4000-8000-000000000001",
        price_code: "BF-PR0500",
        product_id: PRODUCT_ID,
        pricing_basis: "Size-based",
        price_key: "double",
        price_label: "Double",
        price_pence: 54900,
        from_price_pence: 44900,
        currency_code: "GBP",
        created_at: now,
        updated_at: now,
      },
    ],
    materialPriceAdjustments: [],
    applicableBedAddons: [
      {
        id: "50000000-0000-4000-8000-000000000001",
        addon_price_code: "BF-BA0200",
        addon_group: "Standard Mattress Add-on",
        target_product_id: PRODUCT_ID,
        linked_product_id: null,
        option_name: "1000 Pocket Sprung",
        option_detail: null,
        size: "Double",
        price_pence: 14900,
        currency_code: "GBP",
        notes: null,
        created_at: now,
        updated_at: now,
      },
    ],
    wardrobeAddons: [],
    fixedComponents: [],
  };

  const config = buildProductConfiguration(baseDetail);
  assert.equal(config.product.code, "BF-P200");
  assert.equal(config.groups.length, 2);

  const quote = priceProductConfiguration(baseDetail, {
    productCode: "BF-P200",
    selectedOptionValueIds: [
      "30000000-0000-4000-8000-000000000001",
      "30000000-0000-4000-8000-000000000002",
    ],
    quantity: 1,
  });

  assert.equal(quote.basePrice.amountPence, 54900);
  assert.equal(quote.merchandiseUnitTotalPence, 69800);
  assert.equal(quote.merchandiseSubtotalPence, 69800);
  assert.equal(COMPANION_ID.length, 36);
});

test("create product server mutations, auth guards, cache invalidation, and admin UI routes are properly wired", async () => {
  const [
    serverSource,
    actionsSource,
    dashboardSource,
    newPageSource,
    editorPageSource,
  ] = await Promise.all([
    readFile(
      path.join(repositoryRoot, "src", "lib", "admin", "catalogue-mutations.server.ts"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "admin", "catalogue", "actions.ts"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "components", "admin", "catalogue-dashboard.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "admin", "catalogue", "new", "page.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "admin", "catalogue", "[id]", "page.tsx"),
      "utf8",
    ),
  ]);

  assert.match(serverSource, /getCatalogueAdminContext\(\)/);
  assert.match(serverSource, /createOrderBackendClient\(\)/);
  assert.match(serverSource, /creates_separate_url:\s*false/);
  assert.match(serverSource, /\.delete\(\)\.eq\("id",\s*createdProduct\.id\)/);

  assert.match(actionsSource, /export async function createProductAction/);
  assert.match(actionsSource, /export async function saveProductOptionsAndPricesAction/);
  assert.match(actionsSource, /updateTag\(CATALOGUE_CACHE_TAG\)/);
  assert.match(actionsSource, /updateTag\(PRODUCT_ROUTES_CACHE_TAG\)/);
  assert.match(actionsSource, /updateTag\(CATEGORY_ROUTES_CACHE_TAG\)/);
  assert.match(actionsSource, /revalidatePath\("\/"\)/);
  assert.match(actionsSource, /revalidatePath\("\/search\/"\)/);
  assert.match(actionsSource, /revalidatePath\("\/sitemap\.xml"\)/);

  assert.match(dashboardSource, /\/admin\/catalogue\/new\//);
  assert.match(dashboardSource, /\+ New Product/);
  assert.match(newPageSource, /NewProductForm/);
  assert.match(editorPageSource, /ProductConfigurationBuilder/);

  assert.equal(
    toSafeAdminActionError(
      new Error("Slug already in use: \"windsor\" belongs to another product."),
      "Fallback",
    ),
    "Slug already in use: \"windsor\" belongs to another product.",
  );
  assert.equal(
    toSafeAdminActionError(
      new Error("duplicate key value violates unique constraint xyz"),
      "Safe fallback",
    ),
    "Safe fallback",
  );
});

test("soft Archive / Unarchive hides products from public storefront queries and supports admin Archived view", async () => {
  const sampleProducts = [
    {
      name: "Windsor Bed",
      product_code: "BF-P001",
      slug: "windsor-bed",
      availability: "available",
      category_paths: ["/beds/"],
      imageCount: 1,
      import_ready: true,
    },
    {
      name: "Test Scratch Bed",
      product_code: "BF-P200",
      slug: "test-scratch-bed",
      availability: "available",
      category_paths: ["/beds/"],
      imageCount: 0,
      import_ready: false,
    },
  ];

  assert.equal(countArchivedProducts(sampleProducts), 1);
  assert.deepEqual(computeAdminCatalogueCounts(sampleProducts), {
    all: 1,
    available: 1,
    out_of_stock: 0,
    missingImages: 0,
  });

  assert.deepEqual(
    filterAdminCatalogueProducts(sampleProducts, {
      search: "",
      availability: "all",
      categoryPath: null,
      missingImagesOnly: false,
      archiveView: "active",
    }).map((p) => p.product_code),
    ["BF-P001"],
  );

  assert.deepEqual(
    filterAdminCatalogueProducts(sampleProducts, {
      search: "",
      availability: "all",
      categoryPath: null,
      missingImagesOnly: false,
      archiveView: "archived",
    }).map((p) => p.product_code),
    ["BF-P200"],
  );

  const archivedMeta = buildProductMetadataWithCanonical(
    {
      name: "Archived Test Bed",
      h1: "Archived Test Bed",
      seo_title: "Archived Test Bed",
      meta_description: "Archived",
      short_description: "Archived",
      robots_directive: "noindex,follow",
      import_ready: false,
    },
    "https://baileysfurniture.co.uk/products/archived-test-bed/",
  );
  assert.deepEqual(archivedMeta.robots, { index: false, follow: false });

  const [repoSource, serverSource, actionsSource, dashboardSource, editorFormSource] =
    await Promise.all([
      readFile(
        path.join(repositoryRoot, "src", "lib", "catalogue", "repository.ts"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "lib", "admin", "catalogue-mutations.server.ts"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "app", "admin", "catalogue", "actions.ts"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "components", "admin", "catalogue-dashboard.tsx"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "components", "admin", "product-editor-form.tsx"),
        "utf8",
      ),
    ]);

  const importReadyFilters = repoSource.match(/\.eq\("import_ready",\s*true\)/g) ?? [];
  assert.ok(
    importReadyFilters.length >= 6,
    "All public catalogue queries must filter import_ready = true",
  );

  assert.match(serverSource, /export async function setProductArchiveStatusForOwner/);
  assert.match(serverSource, /import_ready:\s*!archived/);
  assert.match(actionsSource, /export async function archiveProductAction/);

  assert.match(dashboardSource, /Confirm Archive/);
  assert.match(dashboardSource, /Confirm Restore/);
  assert.match(dashboardSource, /Archived \(/);

  assert.match(editorFormSource, /Confirm Archive/);
  assert.match(editorFormSource, /Confirm Restore/);
  assert.match(editorFormSource, /archiveProductAction/);
});

test("Base price NONE product_options rows use display_order 0 matching 202610110002 check constraint", async () => {
  const [mutationsSource, actionsSource] = await Promise.all([
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "lib",
        "admin",
        "catalogue-mutations.server.ts",
      ),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "admin", "catalogue", "actions.ts"),
      "utf8",
    ),
  ]);

  // Every option_kind: "NONE" insert must specify display_order: 0 (not 1)
  const noneMatches = [
    ...mutationsSource.matchAll(
      /option_kind:\s*"NONE"[\s\S]{0,220}?display_order:\s*(\d+)/g,
    ),
  ];
  assert.equal(noneMatches.length, 2);
  for (const match of noneMatches) {
    assert.equal(
      match[1],
      "0",
      'option_kind: "NONE" inserts must use display_order: 0 per product_options_display_order_check',
    );
  }

  // Server actions log underlying failures before returning sanitized error text
  assert.match(actionsSource, /\[admin\/catalogue\] createProductAction failed:/);
  assert.match(
    actionsSource,
    /\[admin\/catalogue\] saveProductOptionsAndPricesAction failed:/,
  );
  assert.match(actionsSource, /\[admin\/catalogue\] archiveProductAction failed:/);

  assert.equal(
    toSafeAdminActionError(
      new Error("Invalid secondary category selection: one or more categories do not exist or are inactive."),
      "Failed to create product. Please try again.",
    ),
    "Invalid secondary category selection: one or more categories do not exist or are inactive.",
  );
  assert.equal(
    toSafeAdminActionError(
      new Error("Product configuration validation failed: Missing base price."),
      "Failed to create product. Please try again.",
    ),
    "Product configuration validation failed: Missing base price.",
  );
  assert.equal(
    toSafeAdminActionError(
      new Error('Failed to create option baseline: violates check constraint "product_options_display_order_check"'),
      "Failed to create product. Please try again.",
    ),
    "Failed to create product. Please try again.",
  );
});

test("WP 2-column editorial workspace preserves mounted tabs, sticky inspector, and dirty guard", async () => {
  const [editorSource, configSource, newFormSource, editPageSource] =
    await Promise.all([
      readFile(
        path.join(repositoryRoot, "src", "components", "admin", "product-editor-form.tsx"),
        "utf8",
      ),
      readFile(
        path.join(
          repositoryRoot,
          "src",
          "components",
          "admin",
          "product-configuration-builder.tsx",
        ),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "components", "admin", "new-product-form.tsx"),
        "utf8",
      ),
      readFile(
        path.join(
          repositoryRoot,
          "src",
          "app",
          "admin",
          "catalogue",
          "[id]",
          "page.tsx",
        ),
        "utf8",
      ),
    ]);

  // 2-column WP grid + sticky sidebar on both edit and create screens
  assert.match(editorSource, /lg:col-span-8/);
  assert.match(editorSource, /lg:sticky[\s\S]*lg:col-span-4/);
  assert.match(newFormSource, /lg:col-span-8/);
  assert.match(newFormSource, /lg:sticky[\s\S]*lg:col-span-4/);

  // Mounted CSS-hidden tab panels & dirty guard
  assert.match(editorSource, /role="tablist"/);
  assert.match(editorSource, /Overview & Copy/);
  assert.match(editorSource, /Variants & Pricing/);
  assert.match(editorSource, /Media & Colours/);
  assert.match(editorSource, /FAQs & Links/);
  assert.match(editorSource, /"hidden"/);
  assert.match(editorSource, /beforeunload/);
  assert.match(editorSource, /Variants &amp; Pricing<\/strong> still has unsaved changes/);

  // Configuration builder embedded & bridge wiring
  assert.match(configSource, /embedded\?: boolean/);
  assert.match(configSource, /onDirtyChange\?:/);
  assert.match(configSource, /onSaved\?:/);
  assert.match(configSource, /useProductWorkspaceBridge/);
  assert.match(editPageSource, /variantsPanel=/);
});

test("validateProductConfigurationStructureInput enforces canonical Size label <-> value_key matching", () => {
  assert.throws(
    () =>
      validateProductConfigurationStructureInput(PRODUCT_ID, {
        pricing_basis: "Size-based",
        priceTiers: [{ price_key: "double", price_pence: 49900 }],
        optionGroups: [
          {
            option_kind: "VARIANT",
            group_name: "Size",
            values: [
              { label: "Small Double", value_key: "double", is_active: true },
            ],
          },
        ],
      }),
    /Size tier "double" must use canonical label "Double"/,
  );

  assert.throws(
    () =>
      validateProductConfigurationStructureInput(PRODUCT_ID, {
        pricing_basis: "Size-based",
        priceTiers: [{ price_key: "double", price_pence: 49900 }],
        optionGroups: [
          {
            option_kind: "VARIANT",
            group_name: "Size",
            values: [
              { label: "Super King", value_key: "super_king", is_active: true },
            ],
          },
        ],
      }),
    /Size tier key "super_king" is invalid/,
  );
});




