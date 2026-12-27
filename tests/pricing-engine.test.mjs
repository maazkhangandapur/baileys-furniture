import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildProductConfiguration,
  priceProductConfiguration,
  ProductPricingError,
} from "../src/lib/pricing/engine.ts";
import { isSharedBedAddonApplicableToProduct } from "../src/lib/pricing/shared-addon-applicability.ts";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const dataRoot = path.join(
  repositoryRoot,
  "data",
  "generated",
  "catalogue-import-v1",
);

async function readJson(name) {
  return JSON.parse(await readFile(path.join(dataRoot, `${name}.json`), "utf8"));
}

const [
  products,
  optionGroups,
  optionValues,
  prices,
  bedAddons,
  materialAdjustments,
  wardrobeAddons,
  fixedComponents,
] = await Promise.all([
  readJson("products"),
  readJson("product_options"),
  readJson("product_option_values"),
  readJson("product_prices"),
  readJson("bed_addons"),
  readJson("material_price_adjustments"),
  readJson("wardrobe_addons"),
  readJson("fixed_components"),
]);

const optionValuesByGroup = Map.groupBy(
  optionValues,
  (value) => value.option_group_id,
);
const optionGroupsByProduct = Map.groupBy(
  optionGroups,
  (group) => group.product_id,
);
const pricesByProduct = Map.groupBy(prices, (price) => price.product_id);
const materialAdjustmentsByProduct = Map.groupBy(
  materialAdjustments,
  (adjustment) => adjustment.product_id,
);
const wardrobeAddonsByProduct = Map.groupBy(
  wardrobeAddons,
  (addon) => addon.complete_set_product_id,
);
const fixedComponentsByProduct = Map.groupBy(
  fixedComponents,
  (component) => component.product_id,
);

function detailForProduct(product) {
  return {
    product,
    options: (optionGroupsByProduct.get(product.id) ?? []).map((group) => ({
      ...group,
      values: optionValuesByGroup.get(group.id) ?? [],
    })),
    prices: pricesByProduct.get(product.id) ?? [],
    materialPriceAdjustments:
      materialAdjustmentsByProduct.get(product.id) ?? [],
    applicableBedAddons: bedAddons.filter(
      (addon) =>
        addon.target_product_id === product.id ||
        isSharedBedAddonApplicableToProduct(product.product_code, addon),
    ),
    wardrobeAddons: wardrobeAddonsByProduct.get(product.id) ?? [],
    fixedComponents: fixedComponentsByProduct.get(product.id) ?? [],
  };
}

const details = products.map(detailForProduct);
const detailsByCode = new Map(
  details.map((detail) => [detail.product.product_code, detail]),
);

function detailForCode(productCode) {
  const detail = detailsByCode.get(productCode);
  assert.ok(detail, `Missing fixture for ${productCode}`);
  return detail;
}

function normalizedKey(value) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function groupNamed(detail, name) {
  return detail.options.find((group) => group.group_name === name);
}

function valueWithKey(group, key) {
  const value = group?.values.find((candidate) => candidate.value_key === key);
  assert.ok(value, `Missing ${group?.group_name ?? "option"} value ${key}`);
  return value;
}

function selectedIds(detail, overrides = {}) {
  const selected = [];
  const selectedKeys = new Map();

  for (const group of detail.options) {
    if (group.option_kind === "NONE" || group.group_name === "Material-linked Colour") {
      continue;
    }
    const override = overrides[group.group_name];
    const keys = Array.isArray(override)
      ? override
      : override === undefined
        ? group.option_kind === "VARIANT"
          ? [group.values[0]?.value_key]
          : []
        : override === null
          ? []
          : [override];
    const resolvedKeys = keys.filter(Boolean);
    selectedKeys.set(group.group_name, resolvedKeys);
    for (const key of resolvedKeys) selected.push(valueWithKey(group, key).id);
  }

  const colourGroup = groupNamed(detail, "Material-linked Colour");
  if (colourGroup) {
    const override = overrides[colourGroup.group_name];
    let keys;
    if (override !== undefined) {
      keys = Array.isArray(override) ? override : override === null ? [] : [override];
    } else {
      const materialKey = selectedKeys.get("Material")?.[0];
      const colour = colourGroup.values.find((value) =>
        value.value_key.startsWith(`${materialKey}_`),
      );
      assert.ok(colour, `No colour for material ${materialKey}`);
      keys = [colour.value_key];
    }
    for (const key of keys) selected.push(valueWithKey(colourGroup, key).id);
  }

  return selected;
}

function price(detail, overrides = {}, quantity = 1) {
  return priceProductConfiguration(detail, {
    productCode: detail.product.product_code,
    selectedOptionValueIds: selectedIds(detail, overrides),
    quantity,
  });
}

function assertPricingError(run, expectedCode) {
  assert.throws(run, (error) => {
    assert.ok(error instanceof ProductPricingError);
    assert.equal(error.code, expectedCode);
    return true;
  });
}

test("all 199 products build a typed configuration and deterministically price a base selection", () => {
  assert.equal(details.length, 199);
  const basisCounts = new Map();

  for (const detail of details) {
    const configuration = buildProductConfiguration(detail);
    const result = price(detail);
    basisCounts.set(
      detail.product.pricing_basis,
      (basisCounts.get(detail.product.pricing_basis) ?? 0) + 1,
    );

    assert.equal(configuration.product.code, detail.product.product_code);
    assert.equal(result.productCode, detail.product.product_code);
    assert.equal(result.currencyCode, "GBP");
    assert.ok(Number.isSafeInteger(result.merchandiseUnitTotalPence));
    assert.ok(result.merchandiseUnitTotalPence >= 0);
    assert.equal(result.merchandiseSubtotalPence, result.merchandiseUnitTotalPence);
  }

  assert.deepEqual(Object.fromEntries(basisCounts), {
    "Size-based": 64,
    "Base price": 123,
    "Set-size based": 12,
  });
});

test("all 401 normalized price rows resolve or are explicitly restricted", () => {
  const chairKey = {
    "2_seater": "2",
    "4_seater": "4",
    "6_seater": "6",
  };

  for (const expected of prices) {
    const detail = details.find((candidate) => candidate.product.id === expected.product_id);
    assert.ok(detail);
    const overrides =
      expected.price_key === "base"
        ? {}
        : expected.price_key in chairKey
          ? { "Chair Count": chairKey[expected.price_key] }
          : { Size: expected.price_key };
    if (
      detail.product.product_code === "BF-P041" &&
      expected.price_key === "king_size"
    ) {
      assertPricingError(
        () => price(detail, overrides),
        "UNSUPPORTED_COMBINATION",
      );
      continue;
    }
    const result = price(detail, overrides);
    assert.equal(result.basePrice.sourceCode, expected.price_code);
    assert.equal(result.basePrice.amountPence, expected.price_pence);
  }
});

test("all 284 exact product/material/size adjustments are applied once", () => {
  for (const expected of materialAdjustments) {
    const detail = details.find((candidate) => candidate.product.id === expected.product_id);
    assert.ok(detail);
    const materialGroup = groupNamed(detail, "Material");
    const material = materialGroup?.values.find(
      (value) => value.label === expected.material,
    );
    assert.ok(material);
    const sizeGroup = groupNamed(detail, "Size");
    const size = sizeGroup?.values.find((value) => value.label === expected.size);
    assert.ok(size);

    const result = price(detail, {
      Material: material.value_key,
      Size: size.value_key,
    });
    const applied = result.adjustments.filter(
      (adjustment) => adjustment.sourceCode === expected.adjustment_code,
    );
    assert.equal(applied.length, 1);
    assert.equal(applied[0].amountPence, expected.adjustment_pence);
  }
});

test("all 80 explicitly targeted bed add-on rows resolve without generic fallback", () => {
  const optionGroupName = {
    "Bunk Mattress Package": "Bunk Mattress Package",
    "Luxury Ottoman Storage": "Storage",
  };
  const targeted = bedAddons.filter((addon) => addon.target_product_id !== null);
  assert.equal(targeted.length, 80);

  for (const expected of targeted) {
    const detail = details.find(
      (candidate) => candidate.product.id === expected.target_product_id,
    );
    assert.ok(detail);
    const groupName = optionGroupName[expected.addon_group];
    assert.ok(groupName);
    const group = groupNamed(detail, groupName);
    assert.ok(group);
    const key = normalizedKey(
      [expected.option_name, expected.option_detail].filter(Boolean).join(" "),
    );
    const overrides = { [groupName]: key };
    if (expected.size) {
      const size = groupNamed(detail, "Size")?.values.find(
        (value) => value.label === expected.size,
      );
      assert.ok(size);
      overrides.Size = size.value_key;
    }

    const result = price(detail, overrides);
    const applied = result.adjustments.filter(
      (adjustment) => adjustment.sourceCode === expected.addon_price_code,
    );
    assert.equal(applied.length, 1);
    assert.equal(applied[0].amountPence, expected.price_pence);
  }
});

test("all 52 wardrobe companion mappings resolve independently", () => {
  assert.equal(wardrobeAddons.length, 52);
  for (const expected of wardrobeAddons) {
    const detail = details.find(
      (candidate) => candidate.product.id === expected.complete_set_product_id,
    );
    assert.ok(detail);
    const key = normalizedKey(expected.addon_item);
    const result = price(detail, { "Matching Bedroom Furniture": key });
    const applied = result.adjustments.filter(
      (adjustment) => adjustment.sourceCode === expected.wardrobe_addon_code,
    );
    assert.equal(applied.length, 1);
    assert.equal(applied[0].amountPence, expected.addon_price_pence);
  }
});

test("multiple wardrobe companion items can be selected without duplicate charging", () => {
  const detail = detailForCode("BF-P078");
  const group = groupNamed(detail, "Matching Bedroom Furniture");
  assert.ok(group);
  const keys = group.values.slice(0, 3).map((value) => value.value_key);
  const result = price(detail, { "Matching Bedroom Furniture": keys });
  const companionLines = result.adjustments.filter(
    (item) => item.kind === "wardrobe-addon",
  );
  assert.equal(companionLines.length, 3);
  assert.equal(result.merchandiseUnitTotalPence, result.basePrice.amountPence);
  assert.equal(
    result.independentAddonsSubtotalPence,
    companionLines.reduce((total, item) => total + item.totalPence, 0),
  );
  assert.equal(
    result.merchandiseSubtotalPence,
    result.configuredProductSubtotalPence +
      result.independentAddonsSubtotalPence,
  );
});

test("wardrobe companion quantities remain independent from the main product quantity", () => {
  const detail = detailForCode("BF-P078");
  const group = groupNamed(detail, "Matching Bedroom Furniture");
  assert.ok(group);
  const first = group.values[0];
  const second = group.values[1];
  const variantIds = selectedIds(detail, {
    "Matching Bedroom Furniture": [first.value_key, second.value_key],
  });
  const result = priceProductConfiguration(detail, {
    productCode: detail.product.product_code,
    selectedOptionValueIds: variantIds,
    optionValueQuantities: {
      [first.id]: 3,
      [second.id]: 2,
    },
    quantity: 4,
  });
  const firstLine = result.adjustments.find(
    (item) => item.sourceCode === "BF-WA0001",
  );
  const secondLine = result.adjustments.find(
    (item) => item.sourceCode === "BF-WA0002",
  );
  assert.equal(firstLine?.quantity, 3);
  assert.equal(firstLine?.totalPence, 18000);
  assert.equal(secondLine?.quantity, 2);
  assert.equal(secondLine?.totalPence, 20000);
  assert.equal(
    result.configuredProductSubtotalPence,
    result.merchandiseUnitTotalPence * 4,
  );
  assert.equal(result.independentAddonsSubtotalPence, 38000);
  assert.equal(
    result.merchandiseSubtotalPence,
    result.configuredProductSubtotalPence + 38000,
  );
});

test("fixed included components are exposed but never added as charges", () => {
  assert.equal(fixedComponents.length, 38);
  for (const detail of details.filter((candidate) => candidate.fixedComponents.length)) {
    const configuration = buildProductConfiguration(detail);
    const result = price(detail);
    assert.deepEqual(
      configuration.includedComponents.map((item) => item.component),
      detail.fixedComponents.map((item) => item.component),
    );
    assert.deepEqual(
      result.includedComponents,
      detail.fixedComponents.map((item) => item.component),
    );
    assert.ok(
      result.adjustments.every(
        (item) =>
          !detail.fixedComponents.some(
            (component) => component.fixed_component_code === item.sourceCode,
          ),
      ),
    );
  }
});

test("material-linked colours reject a colour belonging to another material", () => {
  const detail = detailForCode("BF-P058");
  assertPricingError(
    () =>
      price(detail, {
        Material: "crush_velvet",
        "Material-linked Colour": "plush_velvet_black",
      }),
    "INCOMPATIBLE_SELECTION",
  );
});

test("Single divans reject 4 Drawers while supported neutral storage remains zero-cost", () => {
  const detail = detailForCode("BF-P020");
  assertPricingError(
    () => price(detail, { Size: "single", "Divan Storage": "4_drawers" }),
    "UNSUPPORTED_COMBINATION",
  );

  const result = price(detail, { Size: "single", "Divan Storage": "no_drawers" });
  assert.equal(result.adjustments.length, 0);
});

test("reviewed shared divan and mattress prices resolve by complete tuple", () => {
  const detail = detailForCode("BF-P021");
  const result = price(detail, {
    Size: "single",
    "Divan Storage": "2_drawers",
    Headboard: "plain_free_standing",
    Mattress: "orthopaedic",
  });
  assert.deepEqual(
    result.adjustments.map((adjustment) => adjustment.sourceCode).sort(),
    ["BF-BA0001", "BF-BA0029", "BF-BA0040"],
  );
  assert.deepEqual(
    result.adjustments.map((adjustment) => adjustment.amountPence).sort(),
    [4000, 5000, 5000],
  );
});

test("shared mattress pricing selects the exact size-specific record", () => {
  const detail = detailForCode("BF-P020");
  const expected = {
    single: ["BF-BA0001", 5000],
    small_double: ["BF-BA0002", 7000],
    double: ["BF-BA0003", 7000],
    king_size: ["BF-BA0004", 8000],
  };

  for (const [size, [sourceCode, amountPence]] of Object.entries(expected)) {
    const result = price(detail, { Size: size, Mattress: "orthopaedic" });
    const mattress = result.adjustments.find(
      (adjustment) => adjustment.kind === "bed-addon",
    );
    assert.equal(mattress?.sourceCode, sourceCode);
    assert.equal(mattress?.amountPence, amountPence);
  }
});

test("missing and duplicate shared price matches fail closed", () => {
  const detail = detailForCode("BF-P021");
  const missing = {
    ...detail,
    applicableBedAddons: detail.applicableBedAddons.filter(
      (addon) => addon.addon_price_code !== "BF-BA0029",
    ),
  };
  assertPricingError(
    () => price(missing, { Size: "single", "Divan Storage": "2_drawers" }),
    "MISSING_ADDON_PRICE",
  );

  const original = detail.applicableBedAddons.find(
    (addon) => addon.addon_price_code === "BF-BA0029",
  );
  assert.ok(original);
  const duplicate = {
    ...detail,
    applicableBedAddons: [
      ...detail.applicableBedAddons,
      { ...original, id: "duplicate-reviewed-shared-row" },
    ],
  };
  assertPricingError(
    () => price(duplicate, { Size: "single", "Divan Storage": "2_drawers" }),
    "AMBIGUOUS_ADDON_PRICE",
  );
});

test("included headboards and mattresses cannot be charged again", () => {
  const classic = detailForCode("BF-P020");
  const classicConfiguration = buildProductConfiguration(classic);
  assert.ok(
    classicConfiguration.includedComponents.some((item) =>
      /plain headboard included/i.test(item.component),
    ),
  );
  assert.equal(
    classicConfiguration.groups.some((group) => group.name === "Headboard"),
    false,
  );

  const galaxy = detailForCode("BF-P028");
  const galaxyConfiguration = buildProductConfiguration(galaxy);
  assert.ok(
    galaxyConfiguration.includedComponents.some((item) =>
      /mattress included\/fixed/i.test(item.component),
    ),
  );
  assert.equal(
    galaxyConfiguration.groups.some((group) => group.name === "Mattress"),
    false,
  );

  const foreignMattress = valueWithKey(
    groupNamed(classic, "Mattress"),
    "orthopaedic",
  );
  assertPricingError(
    () =>
      priceProductConfiguration(galaxy, {
        productCode: galaxy.product.product_code,
        selectedOptionValueIds: [
          ...selectedIds(galaxy),
          foreignMattress.id,
        ],
        quantity: 1,
      }),
    "UNKNOWN_SELECTION",
  );
});

test("BF-P041 excludes King Size from configuration and rejects direct pricing", () => {
  const detail = detailForCode("BF-P041");
  const configuration = buildProductConfiguration(detail);
  const sizes = configuration.groups.find((group) => group.name === "Size");
  assert.deepEqual(
    sizes?.values.map((value) => value.key),
    ["single", "small_double", "double"],
  );
  assertPricingError(
    () => price(detail, { Size: "king_size" }),
    "UNSUPPORTED_COMBINATION",
  );

  for (const size of ["single", "small_double", "double"]) {
    const result = price(detail, { Size: size, Mattress: "orthopaedic" });
    assert.equal(result.basePrice.key, size);
    assert.equal(result.adjustments.length, 1);
    assert.equal(result.adjustments[0].sourceCode, {
      single: "BF-BA0001",
      small_double: "BF-BA0002",
      double: "BF-BA0003",
    }[size]);
  }
});

test("Lopez Wing remains Free Standing only and resolves its reviewed shared price", () => {
  const headboardGroups = optionGroups.filter(
    (group) => group.group_name === "Headboard",
  );
  assert.ok(headboardGroups.length > 0);
  for (const group of headboardGroups) {
    const values = optionValuesByGroup.get(group.id) ?? [];
    assert.ok(values.some((value) => value.value_key === "lopez_wing_free_standing"));
    assert.ok(
      values.every((value) => value.value_key !== "lopez_wing_wooden_strut"),
    );
  }

  const detail = detailForCode("BF-P021");
  const configuration = buildProductConfiguration(detail);
  const lopezWing = configuration.groups
    .find((group) => group.name === "Headboard")
    ?.values.find((value) => value.key === "lopez_wing_free_standing");
  assert.equal(lopezWing?.priceStatus, "resolved-surcharge");
  const result = price(detail, {
    Size: "single",
    Headboard: "lopez_wing_free_standing",
  });
  assert.equal(result.adjustments[0].sourceCode, "BF-BA0100");
  assert.equal(result.adjustments[0].amountPence, 7000);
});

test("Alina products expose colour variants only and no inferred furniture add-on", () => {
  for (const productCode of ["BF-P129", "BF-P130", "BF-P131"]) {
    const configuration = buildProductConfiguration(detailForCode(productCode));
    assert.deepEqual(configuration.groups.map((group) => group.name), ["Colour"]);
  }
});

test("duplicate, conflicting, and cross-product selections are rejected", () => {
  const detail = detailForCode("BF-P058");
  const ids = selectedIds(detail);
  assertPricingError(
    () =>
      priceProductConfiguration(detail, {
        productCode: detail.product.product_code,
        selectedOptionValueIds: [...ids, ids[0]],
        quantity: 1,
      }),
    "DUPLICATE_SELECTION",
  );

  const colourGroup = groupNamed(detail, "Material-linked Colour");
  assert.ok(colourGroup);
  assertPricingError(
    () =>
      priceProductConfiguration(detail, {
        productCode: detail.product.product_code,
        selectedOptionValueIds: [
          ...ids,
          colourGroup.values.find((value) => !ids.includes(value.id)).id,
        ],
        quantity: 1,
      }),
    "TOO_MANY_SELECTIONS",
  );

  const foreignValue = groupNamed(detailForCode("BF-P001"), "Size").values[0];
  assertPricingError(
    () =>
      priceProductConfiguration(detail, {
        productCode: detail.product.product_code,
        selectedOptionValueIds: [...ids.slice(1), foreignValue.id],
        quantity: 1,
      }),
    "UNKNOWN_SELECTION",
  );
});

test("missing authoritative prices and invalid quantities return explicit safe errors", () => {
  const detail = detailForCode("BF-P001");
  const withoutSinglePrice = {
    ...detail,
    prices: detail.prices.filter((item) => item.price_key !== "single"),
  };
  assertPricingError(() => price(withoutSinglePrice, { Size: "single" }), "MISSING_BASE_PRICE");
  assertPricingError(() => price(detail, {}, 0), "INVALID_QUANTITY");
  assertPricingError(() => price(detail, {}, 1.5), "INVALID_QUANTITY");

  const selectionIds = selectedIds(detail);
  assertPricingError(
    () =>
      priceProductConfiguration(detail, {
        productCode: detail.product.product_code,
        selectedOptionValueIds: selectionIds,
        optionValueQuantities: { [selectionIds[0]]: 2 },
        quantity: 1,
      }),
    "INVALID_QUANTITY",
  );
});

test("quantity multiplies only the deterministic merchandise unit total", () => {
  const detail = detailForCode("BF-P058");
  const result = price(detail, { Storage: "ottoman_storage" }, 3);
  assert.equal(result.adjustments.length, 2);
  assert.equal(
    result.merchandiseSubtotalPence,
    result.merchandiseUnitTotalPence * 3,
  );
  assert.equal(result.quantity, 3);
  assert.ok(!("delivery" in result));
  assert.ok(!("assembly" in result));
  assert.ok(!("payment" in result));
});

test("configuration models cover every confirmed normalized option group", () => {
  const actualNames = new Set(
    details.flatMap((detail) =>
      buildProductConfiguration(detail).groups.map((group) => group.name),
    ),
  );
  assert.deepEqual(
    [...actualNames].sort(),
    [
      "Bunk Mattress Package",
      "Chair Colour",
      "Chair Count",
      "Colour",
      "Corner Side",
      "Divan Storage",
      "Headboard",
      "Matching Bedroom Furniture",
      "Material",
      "Material-linked Colour",
      "Mattress",
      "Size",
      "Storage",
    ],
  );
});

test("server pricing authority accepts identifiers, never client-submitted amounts", async () => {
  const [engineSource, serverSource, repositorySource] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/lib/pricing/engine.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/pricing/server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/catalogue/repository.ts"), "utf8"),
  ]);

  assert.match(serverSource, /import "server-only"/);
  assert.match(serverSource, /getProductDetailByCode\(request\.productCode\)/);
  assert.match(engineSource, /selectedOptionValueIds: readonly string\[\]/);
  assert.doesNotMatch(engineSource, /requestedPrice|submittedPrice|clientPrice/);
  assert.match(repositorySource, /\.eq\("target_product_id", productId\)/);
  assert.match(repositorySource, /target_product_id\.is\.null/);
  assert.match(repositorySource, /isSharedBedAddonApplicableToProduct/);
  assert.doesNotMatch(serverSource, /service[_-]?role/i);
});
