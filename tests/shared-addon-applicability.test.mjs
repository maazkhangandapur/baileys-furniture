import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  SHARED_BED_ADDON_APPLICABILITY,
  isProductOptionValueAllowed,
  isSharedBedAddonApplicableToProduct,
} from "../src/lib/pricing/shared-addon-applicability.ts";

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

const [products, optionGroups, optionValues, bedAddons, fixedComponents] =
  await Promise.all([
    readJson("products"),
    readJson("product_options"),
    readJson("product_option_values"),
    readJson("bed_addons"),
    readJson("fixed_components"),
  ]);

const sharedAddons = bedAddons.filter(
  (addon) => addon.target_product_id === null,
);
const targetedAddons = bedAddons.filter(
  (addon) => addon.target_product_id !== null,
);
const groupsByProduct = Map.groupBy(
  optionGroups,
  (group) => group.product_id,
);
const valuesByGroup = Map.groupBy(
  optionValues.filter((value) => value.is_active),
  (value) => value.option_group_id,
);

function normalizedKey(value) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function activeGroup(product, name) {
  return (groupsByProduct.get(product.id) ?? []).find(
    (group) => group.group_name === name,
  );
}

test("all 103 reviewed shared source rows are present and accounted for", () => {
  assert.equal(sharedAddons.length, 103);
  assert.deepEqual(
    sharedAddons.map((addon) => addon.addon_price_code).sort(),
    Array.from(
      { length: 103 },
      (_, index) => `BF-BA${String(index + 1).padStart(4, "0")}`,
    ),
  );
  assert.deepEqual(
    Object.fromEntries(
      [...Map.groupBy(sharedAddons, (addon) => addon.addon_group)].map(
        ([group, rows]) => [group, rows.length],
      ),
    ),
    {
      "Standard Mattress Add-on": 28,
      "Divan Storage Upgrade": 7,
      "Divan Headboard": 68,
    },
  );

  for (const addon of sharedAddons) {
    assert.ok(
      products.some((product) =>
        isSharedBedAddonApplicableToProduct(product.product_code, addon),
      ),
      `${addon.addon_price_code} has no reviewed product mapping`,
    );
  }
});

test("all 2,124 mappings reproduce from source rows, options, sizes, and manifest", () => {
  const mappings = [];

  for (const product of products) {
    for (const addon of sharedAddons) {
      if (!isSharedBedAddonApplicableToProduct(product.product_code, addon)) {
        continue;
      }

      const rule = SHARED_BED_ADDON_APPLICABILITY[addon.addon_group];
      assert.ok(rule, `Missing rule for ${addon.addon_group}`);
      const addonGroup = activeGroup(product, rule.optionGroupName);
      assert.ok(
        addonGroup,
        `${product.product_code} lacks ${rule.optionGroupName}`,
      );
      const addonValueKey = normalizedKey(
        [addon.option_name, addon.option_detail].filter(Boolean).join(" "),
      );
      assert.ok(
        (valuesByGroup.get(addonGroup.id) ?? []).some(
          (value) => value.value_key === addonValueKey,
        ),
        `${product.product_code} lacks ${addonValueKey}`,
      );

      const sizeGroup = activeGroup(product, "Size");
      assert.ok(sizeGroup, `${product.product_code} lacks Size`);
      assert.ok(
        (valuesByGroup.get(sizeGroup.id) ?? []).some(
          (value) =>
            value.label === addon.size &&
            isProductOptionValueAllowed(
              product.product_code,
              sizeGroup.group_name,
              value.value_key,
            ),
        ),
        `${product.product_code} does not support ${addon.size}`,
      );

      mappings.push({ productCode: product.product_code, addon });
    }
  }

  const counts = Object.fromEntries(
    [...Map.groupBy(mappings, (mapping) => mapping.addon.addon_group)].map(
      ([group, rows]) => [group, rows.length],
    ),
  );
  assert.deepEqual(counts, {
    "Standard Mattress Add-on": 931,
    "Divan Storage Upgrade": 105,
    "Divan Headboard": 1088,
  });
  assert.equal(mappings.length, 2124);
});

test("BF-P041 King is excluded while its three confirmed sizes remain mapped", () => {
  const bfP041MattressRows = sharedAddons.filter(
    (addon) => addon.addon_group === "Standard Mattress Add-on",
  );
  const mapped = bfP041MattressRows.filter((addon) =>
    isSharedBedAddonApplicableToProduct("BF-P041", addon),
  );
  assert.equal(mapped.length, 21);
  assert.deepEqual(
    [...new Set(mapped.map((addon) => addon.size))].sort(),
    ["Double", "Single", "Small Double"],
  );
  assert.ok(
    bfP041MattressRows
      .filter((addon) => addon.size === "King Size")
      .every(
        (addon) =>
          !isSharedBedAddonApplicableToProduct("BF-P041", addon),
      ),
  );
  assert.equal(isProductOptionValueAllowed("BF-P041", "Size", "king_size"), false);
});

test("included and separately targeted components never gain shared eligibility", () => {
  const fixedProductIds = new Set(
    fixedComponents.map((component) => component.product_id),
  );
  const productsByCode = new Map(
    products.map((product) => [product.product_code, product]),
  );

  for (const productCode of [
    "BF-P028",
    "BF-P029",
    "BF-P030",
    "BF-P031",
    "BF-P032",
    "BF-P033",
    "BF-P034",
    "BF-P039",
    "BF-P040",
  ]) {
    assert.ok(fixedProductIds.has(productsByCode.get(productCode).id));
    assert.ok(
      sharedAddons
        .filter((addon) => addon.addon_group === "Standard Mattress Add-on")
        .every(
          (addon) =>
            !isSharedBedAddonApplicableToProduct(productCode, addon),
        ),
    );
  }

  assert.ok(
    sharedAddons
      .filter((addon) => addon.addon_group === "Divan Headboard")
      .every(
        (addon) =>
          !isSharedBedAddonApplicableToProduct("BF-P020", addon),
      ),
  );
  for (const productCode of ["BF-P035", "BF-P036", "BF-P058"]) {
    assert.ok(
      sharedAddons
        .filter((addon) => addon.addon_group === "Divan Storage Upgrade")
        .every(
          (addon) =>
            !isSharedBedAddonApplicableToProduct(productCode, addon),
        ),
    );
  }

  assert.equal(targetedAddons.length, 80);
  assert.ok(
    targetedAddons.every(
      (addon) =>
        (addon.addon_group === "Bunk Mattress Package" ||
          addon.addon_group === "Luxury Ottoman Storage") &&
        !isSharedBedAddonApplicableToProduct("BF-P020", addon),
    ),
  );
});
