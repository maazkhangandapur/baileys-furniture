import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  createInitialConfigurationSelections,
  flattenSelectedOptionValueIds,
  isConfigurationComplete,
  isConfigurationValueAvailable,
  reconcileConfigurationQuantities,
  reconcileConfigurationSelections,
  resolveSelectionsFromSearchParams,
} from "../src/lib/pricing/configuration-state.ts";
import {
  buildProductConfiguration,
  priceProductConfiguration,
} from "../src/lib/pricing/engine.ts";
import {
  InvalidQuoteRequestError,
  parseQuoteRequest,
} from "../src/lib/pricing/quote-contract.ts";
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

const valuesByGroup = Map.groupBy(
  optionValues.filter((value) => value.is_active),
  (value) => value.option_group_id,
);
const groupsByProduct = Map.groupBy(optionGroups, (group) => group.product_id);
const pricesByProduct = Map.groupBy(prices, (price) => price.product_id);
const materialsByProduct = Map.groupBy(
  materialAdjustments,
  (adjustment) => adjustment.product_id,
);
const wardrobesByProduct = Map.groupBy(
  wardrobeAddons,
  (addon) => addon.complete_set_product_id,
);
const fixedByProduct = Map.groupBy(
  fixedComponents,
  (component) => component.product_id,
);

function detailForProduct(product) {
  return {
    product,
    options: (groupsByProduct.get(product.id) ?? []).map((group) => ({
      ...group,
      values: valuesByGroup.get(group.id) ?? [],
    })),
    prices: pricesByProduct.get(product.id) ?? [],
    materialPriceAdjustments: materialsByProduct.get(product.id) ?? [],
    applicableBedAddons: bedAddons.filter(
      (addon) =>
        addon.target_product_id === product.id ||
        isSharedBedAddonApplicableToProduct(product.product_code, addon),
    ),
    wardrobeAddons: wardrobesByProduct.get(product.id) ?? [],
    fixedComponents: fixedByProduct.get(product.id) ?? [],
  };
}

const details = products.map(detailForProduct);
const detailsByCode = new Map(
  details.map((detail) => [detail.product.product_code, detail]),
);

function detailForCode(productCode) {
  const detail = detailsByCode.get(productCode);
  assert.ok(detail, `Missing ${productCode}`);
  return detail;
}

function groupNamed(configuration, name) {
  const group = configuration.groups.find((candidate) => candidate.name === name);
  assert.ok(group, `Missing configuration group ${name}`);
  return group;
}

function valueKey(group, key) {
  const value = group.values.find((candidate) => candidate.key === key);
  assert.ok(value, `Missing ${group.name} value ${key}`);
  return value;
}

function select(configuration, selections, groupName, key) {
  const group = groupNamed(configuration, groupName);
  const value = valueKey(group, key);
  return reconcileConfigurationSelections(configuration, {
    ...selections,
    [group.code]: [value.id],
  });
}

function priceSelection(detail, configuration, selections, quantities = {}) {
  return priceProductConfiguration(detail, {
    productCode: detail.product.product_code,
    selectedOptionValueIds: flattenSelectedOptionValueIds(
      configuration,
      selections,
    ),
    optionValueQuantities: quantities,
    quantity: 1,
  });
}

test("representative product families initialize complete, priceable configurations", () => {
  const dynamicRepresentatives = ["Corner Side", "Chair Count"].map((name) => {
    const group = optionGroups.find((candidate) => candidate.group_name === name);
    assert.ok(group, `No representative with ${name}`);
    return products.find((product) => product.id === group.product_id).product_code;
  });
  const representatives = [
    "BF-P020",
    "BF-P035",
    "BF-P037",
    "BF-P041",
    "BF-P047",
    "BF-P051",
    "BF-P058",
    "BF-P078",
    ...dynamicRepresentatives,
  ];

  for (const productCode of representatives) {
    const detail = detailForCode(productCode);
    const configuration = buildProductConfiguration(detail);
    const selections = createInitialConfigurationSelections(configuration);
    assert.equal(isConfigurationComplete(configuration, selections), true);
    const quote = priceSelection(detail, configuration, selections);
    assert.ok(Number.isSafeInteger(quote.merchandiseSubtotalPence));
  }
});

test("material changes reconcile material-dependent colours", () => {
  const configuration = buildProductConfiguration(detailForCode("BF-P058"));
  let selections = createInitialConfigurationSelections(configuration);
  selections = select(configuration, selections, "Material", "plush_velvet");

  const colourGroup = groupNamed(configuration, "Material-linked Colour");
  const selectedColourId = selections[colourGroup.code][0];
  const selectedColour = colourGroup.values.find(
    (value) => value.id === selectedColourId,
  );
  assert.ok(selectedColour);
  assert.match(selectedColour.key, /^plush_velvet_/);
  assert.ok(
    colourGroup.values
      .filter((value) => !value.key.startsWith("plush_velvet_"))
      .every(
        (value) =>
          !isConfigurationValueAvailable(configuration, value, selections),
      ),
  );
});

test("changing a Divan from Double to Single clears 4 Drawers safely", () => {
  const detail = detailForCode("BF-P020");
  const configuration = buildProductConfiguration(detail);
  let selections = createInitialConfigurationSelections(configuration);
  selections = select(configuration, selections, "Size", "double");
  selections = select(configuration, selections, "Divan Storage", "4_drawers");
  const storageGroup = groupNamed(configuration, "Divan Storage");
  assert.equal(
    valueKey(storageGroup, "4_drawers").id,
    selections[storageGroup.code][0],
  );

  selections = select(configuration, selections, "Size", "single");
  assert.equal(
    valueKey(storageGroup, "no_drawers").id,
    selections[storageGroup.code][0],
  );
  assert.equal(
    isConfigurationValueAvailable(
      configuration,
      valueKey(storageGroup, "4_drawers"),
      selections,
    ),
    false,
  );
});

test("BF-P041 UI model excludes King while retaining three supported sizes", () => {
  const configuration = buildProductConfiguration(detailForCode("BF-P041"));
  assert.deepEqual(
    groupNamed(configuration, "Size").values.map((value) => value.key),
    ["single", "small_double", "double"],
  );
});

test("Lopez Wing is offered only as a size-aware Free Standing headboard", () => {
  const configuration = buildProductConfiguration(detailForCode("BF-P021"));
  const headboards = groupNamed(configuration, "Headboard");
  assert.ok(valueKey(headboards, "lopez_wing_free_standing"));
  assert.ok(
    headboards.values.every(
      (value) => value.key !== "lopez_wing_wooden_strut",
    ),
  );
});

test("live size and mattress selections produce different authoritative prices", () => {
  const detail = detailForCode("BF-P020");
  const configuration = buildProductConfiguration(detail);
  let selections = createInitialConfigurationSelections(configuration);
  selections = select(configuration, selections, "Mattress", "orthopaedic");
  const single = priceSelection(detail, configuration, selections);
  selections = select(configuration, selections, "Size", "king_size");
  const king = priceSelection(detail, configuration, selections);
  assert.equal(single.adjustments.at(-1).sourceCode, "BF-BA0001");
  assert.equal(king.adjustments.at(-1).sourceCode, "BF-BA0004");
  assert.ok(king.merchandiseSubtotalPence > single.merchandiseSubtotalPence);
});

test("wardrobe companion selections preserve independent bounded quantities", () => {
  const detail = detailForCode("BF-P078");
  const configuration = buildProductConfiguration(detail);
  const group = groupNamed(configuration, "Matching Bedroom Furniture");
  const selections = reconcileConfigurationSelections(configuration, {
    ...createInitialConfigurationSelections(configuration),
    [group.code]: [group.values[0].id, group.values[1].id],
  });
  const quantities = reconcileConfigurationQuantities(
    configuration,
    selections,
    { [group.values[0].id]: 3, [group.values[1].id]: 200 },
  );
  assert.equal(quantities[group.values[0].id], 3);
  assert.equal(quantities[group.values[1].id], 99);
  const quote = priceSelection(detail, configuration, selections, quantities);
  assert.equal(quote.adjustments[0].quantity, 3);
  assert.equal(quote.adjustments[1].quantity, 99);
});

test("quote contract accepts identifiers only and rejects browser-submitted amounts", () => {
  const detail = detailForCode("BF-P020");
  const configuration = buildProductConfiguration(detail);
  const selections = createInitialConfigurationSelections(configuration);
  const valid = {
    productCode: "BF-P020",
    selectedOptionValueIds: flattenSelectedOptionValueIds(
      configuration,
      selections,
    ),
    optionValueQuantities: {},
    quantity: 1,
  };
  assert.deepEqual(parseQuoteRequest(valid), valid);
  assert.throws(
    () => parseQuoteRequest({ ...valid, clientPrice: 1 }),
    InvalidQuoteRequestError,
  );
  assert.throws(
    () => parseQuoteRequest({ ...valid, productCode: "BF-P9999" }),
    InvalidQuoteRequestError,
  );
  assert.throws(
    () => parseQuoteRequest({ ...valid, quantity: 0 }),
    InvalidQuoteRequestError,
  );
});

test("interactive UI and quote endpoint retain accessibility and stale-request safeguards", async () => {
  const [componentSource, routeSource, serverSource] = await Promise.all([
    readFile(
      path.join(
        repositoryRoot,
        "src/components/catalogue/product-configurator.tsx",
      ),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src/app/api/pricing/quote/route.ts"),
      "utf8",
    ),
    readFile(path.join(repositoryRoot, "src/lib/pricing/server.ts"), "utf8"),
  ]);

  assert.match(componentSource, /<fieldset/);
  assert.match(componentSource, /<legend/);
  assert.match(componentSource, /type="radio"/);
  assert.match(componentSource, /type="checkbox"/);
  assert.match(componentSource, /aria-live="polite"/);
  assert.match(componentSource, /AbortController/);
  assert.match(componentSource, /requestSequence/);
  assert.match(componentSource, /cache: "no-store"/);

  assert.match(routeSource, /export async function POST/);
  assert.match(routeSource, /parseQuoteRequest/);
  assert.match(routeSource, /calculateServerProductPrice/);
  assert.match(routeSource, /RATE_LIMIT/);
  assert.match(routeSource, /"Cache-Control": "no-store"/);
  assert.doesNotMatch(routeSource, /service[_-]?role/i);
  assert.match(serverSource, /import "server-only"/);
});

test("resolveSelectionsFromSearchParams safely resolves size, chairs, colour, and material params", () => {
  // 1. Bed with Size & Colour (BF-P020)
  const bedDetail = detailForCode("BF-P020");
  const bedConfig = buildProductConfiguration(bedDetail);
  const sizeGroup = groupNamed(bedConfig, "Size");
  const colourGroup = groupNamed(bedConfig, "Colour");

  // Empty / null params return initial defaults
  const defaults = resolveSelectionsFromSearchParams(bedConfig, null);
  assert.deepEqual(defaults, createInitialConfigurationSelections(bedConfig));
  const emptyParams = resolveSelectionsFromSearchParams(bedConfig, {});
  assert.deepEqual(emptyParams, createInitialConfigurationSelections(bedConfig));

  // Resolves size="double"
  const doubleSelections = resolveSelectionsFromSearchParams(bedConfig, {
    size: "double",
  });
  const doubleVal = valueKey(sizeGroup, "double");
  assert.deepEqual(doubleSelections[sizeGroup.code], [doubleVal.id]);

  // Resolves colour="charcoal_grey"
  const charcoalSelections = resolveSelectionsFromSearchParams(bedConfig, {
    colour: "charcoal_grey",
  });
  const charcoalVal = valueKey(colourGroup, "charcoal_grey");
  assert.deepEqual(charcoalSelections[colourGroup.code], [charcoalVal.id]);

  // Resolves both size="king_size" and colour="black"
  const kingBlackSelections = resolveSelectionsFromSearchParams(bedConfig, {
    size: "king_size",
    colour: "black",
  });
  const kingVal = valueKey(sizeGroup, "king_size");
  const blackVal = valueKey(colourGroup, "black");
  assert.deepEqual(kingBlackSelections[sizeGroup.code], [kingVal.id]);
  assert.deepEqual(kingBlackSelections[colourGroup.code], [blackVal.id]);

  // Invalid params safely fall back to valid initial defaults
  const invalidSelections = resolveSelectionsFromSearchParams(bedConfig, {
    size: "non_existent_size_xyz",
    colour: "neon_rainbow",
  });
  assert.ok(isConfigurationComplete(bedConfig, invalidSelections));

  // 2. Dining Table with Chair Count & Chair Colour (BF-P176)
  const diningDetail = detailForCode("BF-P176");
  const diningConfig = buildProductConfiguration(diningDetail);
  const chairGroup = groupNamed(diningConfig, "Chair Count");
  const chairColourGroup = groupNamed(diningConfig, "Chair Colour");

  const fourChairSelections = resolveSelectionsFromSearchParams(diningConfig, {
    chairs: "4",
  });
  const fourVal = valueKey(chairGroup, "4");
  assert.deepEqual(fourChairSelections[chairGroup.code], [fourVal.id]);

  const sixCreamSelections = resolveSelectionsFromSearchParams(diningConfig, {
    chairs: "6",
    colour: "cream",
  });
  const sixVal = valueKey(chairGroup, "6");
  const creamVal = valueKey(chairColourGroup, "cream");
  assert.deepEqual(sixCreamSelections[chairGroup.code], [sixVal.id]);
  assert.deepEqual(sixCreamSelections[chairColourGroup.code], [creamVal.id]);

  // 3. Product with Material & Material-linked Colour (BF-P028 Galaxy)
  const mlcDetail = detailForCode("BF-P028");
  const mlcConfig = buildProductConfiguration(mlcDetail);
  const matGroup = groupNamed(mlcConfig, "Material");
  const mlcGroup = groupNamed(mlcConfig, "Material-linked Colour");

  // Explicit material="plush_velvet" + colour="blue"
  const plushBlueSelections = resolveSelectionsFromSearchParams(mlcConfig, {
    material: "plush_velvet",
    colour: "blue",
  });
  const plushVal = valueKey(matGroup, "plush_velvet");
  const blueVal = valueKey(mlcGroup, "plush_velvet_blue");
  assert.deepEqual(plushBlueSelections[matGroup.code], [plushVal.id]);
  assert.deepEqual(plushBlueSelections[mlcGroup.code], [blueVal.id]);
  assert.ok(isConfigurationComplete(mlcConfig, plushBlueSelections));

  // Carry-over colour="blue" without material should adapt material to plush_velvet
  const autoMatSelections = resolveSelectionsFromSearchParams(mlcConfig, {
    colour: "blue",
  });
  assert.deepEqual(autoMatSelections[matGroup.code], [plushVal.id]);
  assert.deepEqual(autoMatSelections[mlcGroup.code], [blueVal.id]);
  assert.ok(isConfigurationComplete(mlcConfig, autoMatSelections));
});
