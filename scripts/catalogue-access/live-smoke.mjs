import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

const virtualModules = new Map([
  ["server-only", "export {};"],
  [
    "next/cache",
    "export function cacheLife() {} export function cacheTag() {}",
  ],
]);

function resolveTypeScriptFile(candidate) {
  for (const file of [candidate, `${candidate}.ts`, `${candidate}.tsx`]) {
    if (existsSync(file)) {
      return { shortCircuit: true, url: pathToFileURL(file).href };
    }
  }

  for (const file of [
    path.join(candidate, "index.ts"),
    path.join(candidate, "index.tsx"),
  ]) {
    if (existsSync(file)) {
      return { shortCircuit: true, url: pathToFileURL(file).href };
    }
  }

  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const virtualSource = virtualModules.get(specifier);
    if (virtualSource !== undefined) {
      return {
        shortCircuit: true,
        url: `data:text/javascript,${encodeURIComponent(virtualSource)}`,
      };
    }

    if (specifier.startsWith("@/")) {
      const resolved = resolveTypeScriptFile(
        path.join(repositoryRoot, "src", specifier.slice(2)),
      );
      if (resolved) return resolved;
    }

    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
      const resolved = resolveTypeScriptFile(
        fileURLToPath(new URL(specifier, context.parentURL)),
      );
      if (resolved) return resolved;
    }

    return nextResolve(specifier, context);
  },
});

const nextEnv = await import("@next/env");
const loadEnvConfig = nextEnv.loadEnvConfig ?? nextEnv.default?.loadEnvConfig;
loadEnvConfig(repositoryRoot, false, {
  error() {},
  info() {},
});

const requiredEnvironmentVariables = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
];
const missingEnvironmentVariables = requiredEnvironmentVariables.filter(
  (name) => !process.env[name]?.trim(),
);

if (missingEnvironmentVariables.length > 0) {
  process.stdout.write(
    `${JSON.stringify(
      {
        status: "failed",
        classification: "environment",
        missingEnvironmentVariables,
      },
      null,
      2,
    )}\n`,
  );
  process.exitCode = 2;
} else {
  await runSmokeTest();
}

async function readFixture(name) {
  const file = path.join(
    repositoryRoot,
    "data",
    "generated",
    "catalogue-import-v1",
    `${name}.json`,
  );
  return JSON.parse(await readFile(file, "utf8"));
}

function summarizeFailure(error) {
  if (error?.name === "CatalogueRepositoryError") {
    return {
      classification: "database-or-rls",
      message: error.message,
      operation: error.operation,
    };
  }

  if (error?.name === "AssertionError") {
    return {
      classification: "repository-or-database-contract",
      message: error.message,
    };
  }

  return {
    classification: "smoke-runner",
    message: "The live smoke runner encountered an unexpected error.",
  };
}

function sanitizeDiagnosticMessage(message) {
  if (typeof message !== "string") return null;
  return message
    .replace(/https?:\/\/\S+/gi, "[redacted-url]")
    .replace(/eyJ[A-Za-z0-9._-]+/g, "[redacted-token]")
    .slice(0, 300);
}

async function diagnoseAnonymousCategoryRead() {
  try {
    const { createCatalogueClient } = await import(
      pathToFileURL(
        path.join(repositoryRoot, "src", "lib", "supabase", "catalogue.ts"),
      ).href
    );
    const { count, error, status, statusText } = await createCatalogueClient()
      .from("categories")
      .select("id", { count: "exact", head: true })
      .eq("route_status", "ACTIVE")
      .eq("launch_indexable", true);

    return {
      kind: error ? "postgrest" : "success",
      status,
      statusText,
      count,
      errorCode: error?.code ?? null,
      errorMessage: sanitizeDiagnosticMessage(error?.message),
    };
  } catch (error) {
    return {
      kind: "transport-or-client",
      errorName: error?.name ?? "UnknownError",
      errorCode: error?.cause?.code ?? error?.code ?? null,
      errorMessage: sanitizeDiagnosticMessage(error?.message),
    };
  }
}

async function runSmokeTest() {
  const checks = [];

  function check(name, details, assertion) {
    assertion();
    checks.push({ name, status: "passed", ...details });
  }

  try {
    const repository = await import(
      pathToFileURL(
        path.join(repositoryRoot, "src", "lib", "catalogue", "repository.ts"),
      ).href
    );
    const pricing = await import(
      pathToFileURL(
        path.join(repositoryRoot, "src", "lib", "pricing", "engine.ts"),
      ).href
    );
    const configurationState = await import(
      pathToFileURL(
        path.join(
          repositoryRoot,
          "src",
          "lib",
          "pricing",
          "configuration-state.ts",
        ),
      ).href
    );
    const { createCatalogueClient } = await import(
      pathToFileURL(
        path.join(repositoryRoot, "src", "lib", "supabase", "catalogue.ts"),
      ).href
    );

    const [
      fixtureProducts,
      fixtureOptionGroups,
      fixtureOptionValues,
      fixtureBedAddons,
      fixtureMaterialAdjustments,
      fixtureWardrobeAddons,
      fixtureFixedComponents,
    ] = await Promise.all([
      readFixture("products"),
      readFixture("product_options"),
      readFixture("product_option_values"),
      readFixture("bed_addons"),
      readFixture("material_price_adjustments"),
      readFixture("wardrobe_addons"),
      readFixture("fixed_components"),
    ]);

    const [categories, categoryRoutes, productRoutes] = await Promise.all([
      repository.getPublicCategories(),
      repository.getPublicCategoryRoutes(),
      repository.getPublicProductRoutes(),
    ]);

    check(
      "public categories",
      { actual: categories.length, expected: 52 },
      () => assert.equal(categories.length, 52),
    );
    check(
      "public category routes",
      { actual: categoryRoutes.length, expected: 52 },
      () => assert.equal(categoryRoutes.length, 52),
    );
    check(
      "public product routes",
      { actual: productRoutes.length, expected: 199 },
      () => assert.equal(productRoutes.length, 199),
    );

    const categoryPathById = new Map(
      categories.map((category) => [category.id, category.url_path]),
    );
    check(
      "category routes use database canonical paths",
      { verified: categoryRoutes.length },
      () => {
        assert.ok(
          categoryRoutes.every(
            (route) => categoryPathById.get(route.id) === route.url_path,
          ),
        );
      },
    );
    check(
      "product routes use database canonical paths",
      { verified: productRoutes.length },
      () => {
        assert.ok(
          productRoutes.every(
            (route) => route.canonical_path === `/products/${route.slug}/`,
          ),
        );
      },
    );

    const futurePaths = [
      "/sofa-beds/corner-sofa-beds/",
      "/sofa-beds/2-seater-sofa-beds/",
      "/sofa-beds/3-seater-sofa-beds/",
      "/sofa-beds/sofa-bed-sets/",
    ];
    const futureResults = await Promise.all(
      futurePaths.map((urlPath) => repository.getPublicCategoryByPath(urlPath)),
    );
    check(
      "future categories remain excluded by RLS",
      { excluded: futureResults.filter((result) => result === null).length },
      () => assert.ok(futureResults.every((result) => result === null)),
    );

    const bedsListing = await repository.getPublicCategoryProductsByPath("/beds/");
    check(
      "category listing uses active visible relationships",
      { actual: bedsListing?.items.length ?? 0, expected: 52 },
      () => {
        assert.ok(bedsListing);
        assert.equal(bedsListing.items.length, 52);
        assert.ok(
          bedsListing.items.every(
            ({ relation }) =>
              relation.launch_active === true && relation.show_in_listing === true,
          ),
        );
      },
    );

    const bfP041Route = productRoutes.find(
      (route) => route.product_code === "BF-P041",
    );
    assert.ok(bfP041Route);
    const [bfP041Product, bfP041Detail] = await Promise.all([
      repository.getProductBySlug(bfP041Route.slug),
      repository.getProductDetail(bfP041Route.slug),
    ]);
    const catalogueClient = createCatalogueClient();
    const [rawSizeGroupResult, rawPricesResult] = await Promise.all([
      catalogueClient
        .from("product_options")
        .select("id")
        .eq("product_id", bfP041Route.id)
        .eq("group_name", "Size")
        .maybeSingle(),
      catalogueClient
        .from("product_prices")
        .select("price_key,price_pence")
        .eq("product_id", bfP041Route.id),
    ]);
    assert.equal(rawSizeGroupResult.error, null);
    assert.ok(rawSizeGroupResult.data);
    assert.equal(rawPricesResult.error, null);
    const rawValuesResult = await catalogueClient
      .from("product_option_values")
      .select("id,value_key,label,is_active")
      .eq("option_group_id", rawSizeGroupResult.data.id);
    assert.equal(rawValuesResult.error, null);
    const rawKingValue = rawValuesResult.data?.find(
      (value) => value.value_key === "king_size",
    );
    const rawKingPrice = rawPricesResult.data?.find(
      (price) => price.price_key === "king_size",
    );
    check(
      "product lookup by slug",
      { productCode: bfP041Product?.product_code ?? null },
      () => assert.equal(bfP041Product?.product_code, "BF-P041"),
    );
    check(
      "BF-P041 raw King Size source rows remain retained",
      { pricePence: 23000, option: "King Size" },
      () => {
        assert.ok(rawKingValue);
        assert.equal(rawKingValue.label, "King Size");
        assert.equal(rawKingValue.is_active, true);
        assert.equal(rawKingPrice?.price_pence, 23000);
      },
    );
    check(
      "BF-P041 public detail and configuration exclude King Size",
      { allowedSizes: ["single", "small_double", "double"] },
      () => {
        assert.ok(bfP041Detail);
        const detailSizes = bfP041Detail.options
          .find((group) => group.group_name === "Size")
          ?.values.map((value) => value.value_key);
        const configuration = pricing.buildProductConfiguration(bfP041Detail);
        const configurationSizes = configuration.groups
          .find((group) => group.name === "Size")
          ?.values.map((value) => value.key);
        assert.deepEqual(detailSizes, ["single", "small_double", "double"]);
        assert.deepEqual(configurationSizes, [
          "single",
          "small_double",
          "double",
        ]);
        assert.ok(
          !bfP041Detail.prices.some((price) => price.price_key === "king_size"),
        );
      },
    );
    check(
      "BF-P041 valid sizes price and raw King identifier is rejected",
      { single: 19000, smallDouble: 21000, double: 21000 },
      () => {
        assert.ok(bfP041Detail);
        assert.ok(rawKingValue);
        const configuration = pricing.buildProductConfiguration(bfP041Detail);
        const initialSelections =
          configurationState.createInitialConfigurationSelections(configuration);
        const sizeGroup = configuration.groups.find(
          (group) => group.name === "Size",
        );
        assert.ok(sizeGroup);
        for (const [sizeKey, expectedPence] of [
          ["single", 19000],
          ["small_double", 21000],
          ["double", 21000],
        ]) {
          const size = sizeGroup.values.find((value) => value.key === sizeKey);
          assert.ok(size);
          const selections = configurationState.reconcileConfigurationSelections(
            configuration,
            { ...initialSelections, [sizeGroup.code]: [size.id] },
          );
          const result = pricing.priceProductConfiguration(bfP041Detail, {
            productCode: "BF-P041",
            selectedOptionValueIds:
              configurationState.flattenSelectedOptionValueIds(
                configuration,
                selections,
              ),
            quantity: 1,
          });
          assert.equal(result.merchandiseSubtotalPence, expectedPence);
        }

        const selectedIds =
          configurationState.flattenSelectedOptionValueIds(
            configuration,
            initialSelections,
          );
        const publicSizeIds = new Set(sizeGroup.values.map((value) => value.id));
        assert.throws(
          () =>
            pricing.priceProductConfiguration(bfP041Detail, {
              productCode: "BF-P041",
              selectedOptionValueIds: selectedIds
                .filter((id) => !publicSizeIds.has(id))
                .concat(rawKingValue.id),
              quantity: 1,
            }),
          (error) => error?.code === "UNKNOWN_SELECTION",
        );
      },
    );
    check(
      "product detail child collections are assembled",
      {
        options: bfP041Detail?.options.length ?? 0,
        prices: bfP041Detail?.prices.length ?? 0,
      },
      () => {
        assert.ok(bfP041Detail);
        assert.ok(Array.isArray(bfP041Detail.options));
        assert.ok(Array.isArray(bfP041Detail.prices));
        assert.ok(Array.isArray(bfP041Detail.materialPriceAdjustments));
        assert.ok(Array.isArray(bfP041Detail.applicableBedAddons));
        assert.ok(Array.isArray(bfP041Detail.wardrobeAddons));
        assert.ok(Array.isArray(bfP041Detail.fixedComponents));
      },
    );

    const productFixtureById = new Map(
      fixtureProducts.map((product) => [product.id, product]),
    );
    const detailSlugs = {
      materialAdjustment: productFixtureById.get(
        fixtureMaterialAdjustments[0].product_id,
      )?.slug,
      targetedBedAddon: productFixtureById.get(
        fixtureBedAddons.find((addon) => addon.target_product_id)?.target_product_id,
      )?.slug,
      wardrobeAddon: productFixtureById.get(
        fixtureWardrobeAddons[0].complete_set_product_id,
      )?.slug,
      fixedComponent: productFixtureById.get(
        fixtureFixedComponents[0].product_id,
      )?.slug,
    };
    assert.ok(Object.values(detailSlugs).every(Boolean));

    const [materialDetail, bedAddonDetail, wardrobeDetail, fixedDetail] =
      await Promise.all([
        repository.getProductDetail(detailSlugs.materialAdjustment),
        repository.getProductDetail(detailSlugs.targetedBedAddon),
        repository.getProductDetail(detailSlugs.wardrobeAddon),
        repository.getProductDetail(detailSlugs.fixedComponent),
      ]);
    check(
      "representative adjustments and applicable add-ons",
      {
        materialAdjustments: materialDetail?.materialPriceAdjustments.length ?? 0,
        bedAddons: bedAddonDetail?.applicableBedAddons.length ?? 0,
        wardrobeAddons: wardrobeDetail?.wardrobeAddons.length ?? 0,
        fixedComponents: fixedDetail?.fixedComponents.length ?? 0,
      },
      () => {
        assert.ok((materialDetail?.materialPriceAdjustments.length ?? 0) > 0);
        assert.ok((bedAddonDetail?.applicableBedAddons.length ?? 0) > 0);
        assert.ok((wardrobeDetail?.wardrobeAddons.length ?? 0) > 0);
        assert.ok((fixedDetail?.fixedComponents.length ?? 0) > 0);
      },
    );

    const alinaCodes = ["BF-P129", "BF-P130", "BF-P131"];
    const alinaRoutes = alinaCodes.map((productCode) => {
      const route = productRoutes.find((item) => item.product_code === productCode);
      assert.ok(route);
      return route;
    });
    const alinaOptions = await Promise.all(
      alinaRoutes.map((route) => repository.getProductOptions(route.id)),
    );
    const excludedAlinaGroups = new Set([
      "BF-OG0275",
      "BF-OG0277",
      "BF-OG0279",
    ]);
    check(
      "Alina inferred add-on exclusions",
      { productsVerified: alinaOptions.length },
      () => {
        assert.ok(
          alinaOptions.every(
            (groups) =>
              groups.length === 1 &&
              groups[0].group_name === "Colour" &&
              !groups.some((group) =>
                excludedAlinaGroups.has(group.option_group_code),
              ),
          ),
        );
      },
    );

    const fixtureValuesByGroupId = new Map();
    for (const value of fixtureOptionValues) {
      const values = fixtureValuesByGroupId.get(value.option_group_id) ?? [];
      values.push(value);
      fixtureValuesByGroupId.set(value.option_group_id, values);
    }
    const lopezProductIds = [
      ...new Set(
        fixtureOptionGroups
          .filter(
            (group) =>
              group.group_name === "Headboard" &&
              (fixtureValuesByGroupId.get(group.id) ?? []).some(
                (value) => value.value_key === "lopez_wing_free_standing",
              ),
          )
          .map((group) => group.product_id),
      ),
    ];
    const liveHeadboardOptions = await Promise.all(
      lopezProductIds.map((productId) => repository.getProductOptions(productId)),
    );
    const liveHeadboardValues = liveHeadboardOptions
      .flat()
      .filter((group) => group.group_name === "Headboard")
      .flatMap((group) => group.values);
    check(
      "Lopez Wing Free Standing restriction",
      { productsVerified: lopezProductIds.length },
      () => {
        assert.ok(
          liveHeadboardValues.some(
            (value) => value.value_key === "lopez_wing_free_standing",
          ),
        );
        assert.ok(
          !liveHeadboardValues.some(
            (value) =>
              /lopez_wings?_wooden_strut/i.test(value.value_key) ||
              /lopez wings?.*wooden strut/i.test(value.label),
          ),
        );
      },
    );

    const classicDivan = productRoutes.find(
      (route) => route.product_code === "BF-P020",
    );
    assert.ok(classicDivan);
    const genericBedAddons = await repository.getApplicableBedAddons(
      classicDivan.id,
    );
    check(
      "untargeted generic bed add-ons remain excluded",
      { returned: genericBedAddons.length },
      () => {
        assert.equal(genericBedAddons.length, 0);
        assert.ok(
          (bedAddonDetail?.applicableBedAddons ?? []).every(
            (addon) => addon.target_product_id === bedAddonDetail?.product.id,
          ),
        );
      },
    );

    process.stdout.write(
      `${JSON.stringify(
        {
          status: "passed",
          connection: "live-anon-read-only",
          checks,
          summary: {
            publicCategories: categories.length,
            publicCategoryRoutes: categoryRoutes.length,
            publicProductRoutes: productRoutes.length,
            futureCategoriesExcluded: futureResults.length,
            requestsAreBounded: true,
          },
        },
        null,
        2,
      )}\n`,
    );
  } catch (error) {
    const diagnostic = await diagnoseAnonymousCategoryRead();
    process.stdout.write(
      `${JSON.stringify(
        {
          status: "failed",
          ...summarizeFailure(error),
          diagnostic,
          passedChecks: checks,
        },
        null,
        2,
      )}\n`,
    );
    process.exitCode = 1;
  }
}
