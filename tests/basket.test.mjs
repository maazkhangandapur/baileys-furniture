import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  addBasketLine,
  basketItemCount,
  BASKET_STORAGE_VERSION,
  createBasketLine,
  emptyBasket,
  parseStoredBasket,
  parseStoredBasketJson,
  removeBasketLine,
  updateBasketLineQuantity,
} from "../src/lib/basket/model.ts";
import {
  InvalidBasketRequestError,
  isBasketRequestBodyTooLarge,
  parseBasketValidationRequest,
} from "../src/lib/basket/validation-contract.ts";
import { validateBasketAgainstCatalogue } from "../src/lib/basket/validate.ts";
import {
  createInitialConfigurationSelections,
  flattenSelectedOptionValueIds,
  reconcileConfigurationSelections,
} from "../src/lib/pricing/configuration-state.ts";
import {
  buildProductConfiguration,
  priceProductConfiguration,
} from "../src/lib/pricing/engine.ts";
import { isSharedBedAddonApplicableToProduct } from "../src/lib/pricing/shared-addon-applicability.ts";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataRoot = path.join(repositoryRoot, "data", "generated", "catalogue-import-v1");

async function fixture(name) {
  return JSON.parse(await readFile(path.join(dataRoot, `${name}.json`), "utf8"));
}

const [products, optionGroups, optionValues, prices, bedAddons, materialAdjustments, wardrobeAddons, fixedComponents] =
  await Promise.all([
    fixture("products"),
    fixture("product_options"),
    fixture("product_option_values"),
    fixture("product_prices"),
    fixture("bed_addons"),
    fixture("material_price_adjustments"),
    fixture("wardrobe_addons"),
    fixture("fixed_components"),
  ]);

const valuesByGroup = Map.groupBy(optionValues.filter((value) => value.is_active), (value) => value.option_group_id);
const groupsByProduct = Map.groupBy(optionGroups, (group) => group.product_id);
const pricesByProduct = Map.groupBy(prices, (price) => price.product_id);
const materialsByProduct = Map.groupBy(materialAdjustments, (item) => item.product_id);
const wardrobesByProduct = Map.groupBy(wardrobeAddons, (item) => item.complete_set_product_id);
const fixedByProduct = Map.groupBy(fixedComponents, (item) => item.product_id);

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
const detailsByCode = new Map(details.map((detail) => [detail.product.product_code, detail]));
function detailForCode(code) {
  const detail = detailsByCode.get(code);
  assert.ok(detail, `Missing ${code}`);
  return detail;
}
async function loader(code) {
  return detailsByCode.get(code) ?? null;
}

function requestFor(code, quantity = 1) {
  const detail = detailForCode(code);
  const configuration = buildProductConfiguration(detail);
  const selections = createInitialConfigurationSelections(configuration);
  const request = {
    productCode: code,
    selectedOptionValueIds: flattenSelectedOptionValueIds(configuration, selections),
    optionValueQuantities: {},
    quantity,
    companionItems: [],
  };
  priceProductConfiguration(detail, request);
  return request;
}

function storageInput(request, snapshotName = "Test product") {
  return {
    productCode: request.productCode,
    selectedOptionValueIds: request.selectedOptionValueIds,
    optionValueQuantities: request.optionValueQuantities,
    quantity: request.quantity,
    companionItems: request.companionItems,
    snapshot: {
      productName: snapshotName,
      canonicalPath: `/products/${snapshotName.toLowerCase().replaceAll(" ", "-")}/`,
      selections: [],
    },
  };
}

test("Add to Basket merges identical configurations and separates different ones", () => {
  const first = requestFor("BF-P020");
  let basket = addBasketLine(emptyBasket(), storageInput(first, "Classic Divan"));
  basket = addBasketLine(basket, storageInput(first, "Classic Divan"));
  assert.equal(basket.lines.length, 1);
  assert.equal(basket.lines[0].quantity, 2);

  const detail = detailForCode("BF-P020");
  const configuration = buildProductConfiguration(detail);
  const selections = createInitialConfigurationSelections(configuration);
  const size = configuration.groups.find((group) => group.name === "Size");
  const double = size.values.find((value) => value.key === "double");
  const differentSelections = reconcileConfigurationSelections(configuration, {
    ...selections,
    [size.code]: [double.id],
  });
  const different = {
    ...first,
    selectedOptionValueIds: flattenSelectedOptionValueIds(configuration, differentSelections),
  };
  basket = addBasketLine(basket, storageInput(different, "Classic Divan"));
  assert.equal(basket.lines.length, 2);
  assert.notEqual(basket.lines[0].signature, basket.lines[1].signature);
});

test("quantity changes, removal, counts and versioned persistence are deterministic", () => {
  const request = requestFor("BF-P001");
  let basket = addBasketLine(emptyBasket(), storageInput(request));
  basket = updateBasketLineQuantity(basket, basket.lines[0].signature, 4);
  assert.equal(basket.lines[0].quantity, 4);
  assert.equal(basketItemCount(basket), 4);
  const roundTrip = parseStoredBasket(JSON.parse(JSON.stringify(basket)));
  assert.deepEqual(roundTrip, basket);
  basket = removeBasketLine(basket, basket.lines[0].signature);
  assert.equal(basket.lines.length, 0);
});

test("malformed, tampered and outdated local storage fails safely to an empty basket", () => {
  assert.deepEqual(parseStoredBasketJson("not-json"), emptyBasket());
  assert.deepEqual(
    parseStoredBasketJson(JSON.stringify({ version: BASKET_STORAGE_VERSION + 1, lines: [] })),
    emptyBasket(),
  );
  const line = createBasketLine(storageInput(requestFor("BF-P001")));
  assert.deepEqual(
    parseStoredBasketJson(JSON.stringify({ version: 1, lines: [{ ...line, signature: "tampered" }] })),
    emptyBasket(),
  );
});

test("wardrobe companions persist product IDs and quantities independently", () => {
  const detail = detailForCode("BF-P078");
  const configuration = buildProductConfiguration(detail);
  const group = configuration.groups.find((candidate) => candidate.name === "Matching Bedroom Furniture");
  assert.ok(group);
  const selections = reconcileConfigurationSelections(configuration, {
    ...createInitialConfigurationSelections(configuration),
    [group.code]: [group.values[0].id, group.values[1].id],
  });
  const optionValueQuantities = { [group.values[0].id]: 3, [group.values[1].id]: 2 };
  const pricingRequest = {
    productCode: "BF-P078",
    selectedOptionValueIds: flattenSelectedOptionValueIds(configuration, selections),
    optionValueQuantities,
    quantity: 4,
  };
  const quote = priceProductConfiguration(detail, pricingRequest);
  const companionItems = quote.adjustments
    .filter((item) => item.kind === "wardrobe-addon")
    .map((item) => ({
      optionValueId: item.optionValueId,
      productId: item.relatedProductId,
      quantity: item.quantity,
    }));
  const line = createBasketLine({ ...pricingRequest, companionItems });
  assert.equal(line.companionItems.length, 2);
  assert.deepEqual(
    line.companionItems.map((item) => item.quantity).sort((left, right) => left - right),
    [2, 3],
  );
  assert.equal(basketItemCount({ version: 1, lines: [line] }), 9);
});

test("authoritative validation calculates COD-only and mixed-basket policy", async () => {
  const codProduct = products.find((product) => product.cod_eligible);
  const advanceProduct = products.find((product) => !product.cod_eligible);
  const codOnly = await validateBasketAgainstCatalogue(
    { lines: [requestFor(codProduct.product_code, 2)] },
    loader,
  );
  assert.equal(codOnly.paymentState, "cod_eligible");
  assert.equal(codOnly.readyForCheckout, true);

  const mixed = await validateBasketAgainstCatalogue(
    { lines: [requestFor(codProduct.product_code), requestFor(advanceProduct.product_code)] },
    loader,
  );
  assert.equal(mixed.paymentState, "advance_payment_only");
  assert.equal(mixed.readyForCheckout, true);
});

test("multi-line subtotal uses only server-repriced integer-pence totals", async () => {
  const requests = [requestFor("BF-P001", 2), requestFor("BF-P008", 3)];
  const result = await validateBasketAgainstCatalogue({ lines: requests }, loader);
  assert.equal(result.lines.length, 2);
  assert.equal(
    result.merchandiseSubtotalPence,
    result.lines.reduce((total, line) => total + line.quote.merchandiseSubtotalPence, 0),
  );
  assert.ok(Number.isSafeInteger(result.merchandiseSubtotalPence));
});

test("stale availability preserves a visible invalid line and blocks progression", async () => {
  const request = requestFor("BF-P001");
  const unavailableLoader = async (code) => {
    const detail = await loader(code);
    return detail
      ? { ...detail, product: { ...detail.product, availability: "out_of_stock" } }
      : null;
  };
  const result = await validateBasketAgainstCatalogue({ lines: [request] }, unavailableLoader);
  assert.equal(result.lines.length, 1);
  assert.equal(result.lines[0].errors[0].code, "OUT_OF_STOCK");
  assert.equal(result.paymentState, "not_ready");
  assert.equal(result.merchandiseSubtotalPence, null);
});

test("cross-product option injection and BF-P041 King Size are rejected", async () => {
  const valid = requestFor("BF-P041");
  const foreign = requestFor("BF-P001").selectedOptionValueIds[0];
  const injected = await validateBasketAgainstCatalogue(
    { lines: [{ ...valid, selectedOptionValueIds: [...valid.selectedOptionValueIds, foreign] }] },
    loader,
  );
  assert.equal(injected.lines[0].errors[0].code, "UNKNOWN_SELECTION");

  const detail = detailForCode("BF-P041");
  const king = detail.options
    .find((group) => group.group_name === "Size")
    .values.find((value) => value.value_key === "king_size");
  const sizeIds = new Set(detail.options.find((group) => group.group_name === "Size").values.map((value) => value.id));
  const kingRequest = {
    ...valid,
    selectedOptionValueIds: valid.selectedOptionValueIds
      .filter((id) => !sizeIds.has(id))
      .concat(king.id),
  };
  const rejected = await validateBasketAgainstCatalogue({ lines: [kingRequest] }, loader);
  assert.equal(rejected.lines[0].errors[0].code, "UNSUPPORTED_COMBINATION");
});

test("contracts reject quantity overflow, too many lines and conflicting companion IDs", () => {
  const valid = requestFor("BF-P001");
  assert.throws(
    () => parseBasketValidationRequest({ lines: [{ ...valid, quantity: 100 }] }),
    InvalidBasketRequestError,
  );
  assert.throws(
    () => parseBasketValidationRequest({ lines: [{ ...valid, clientPrice: 1 }] }),
    InvalidBasketRequestError,
  );
  assert.throws(
    () => parseBasketValidationRequest({ lines: Array.from({ length: 26 }, () => valid) }),
    InvalidBasketRequestError,
  );
  assert.equal(isBasketRequestBodyTooLarge("x".repeat(65_536)), false);
  assert.equal(isBasketRequestBodyTooLarge("x".repeat(65_537)), true);

  const uuidA = "00000000-0000-4000-8000-000000000001";
  const uuidB = "00000000-0000-4000-8000-000000000002";
  const productId = "00000000-0000-4000-8000-000000000003";
  assert.throws(
    () =>
      parseBasketValidationRequest({
        lines: [
          {
            ...valid,
            selectedOptionValueIds: [uuidA, uuidB],
            optionValueQuantities: { [uuidA]: 1, [uuidB]: 1 },
            companionItems: [
              { optionValueId: uuidA, productId, quantity: 1 },
              { optionValueId: uuidB, productId, quantity: 1 },
            ],
          },
        ],
      }),
    InvalidBasketRequestError,
  );
});

test("integer overflow fails closed with a per-line safe error", async () => {
  const request = requestFor("BF-P001", 2);
  const overflowLoader = async () => {
    const detail = detailForCode("BF-P001");
    const selectedSize = detail.options
      .find((group) => group.group_name === "Size")
      .values.find((value) => request.selectedOptionValueIds.includes(value.id));
    return {
      ...detail,
      prices: detail.prices.map((price) =>
        price.price_key === selectedSize.value_key
          ? { ...price, price_pence: Number.MAX_SAFE_INTEGER }
          : price,
      ),
    };
  };
  const result = await validateBasketAgainstCatalogue({ lines: [request] }, overflowLoader);
  assert.equal(result.lines[0].errors[0].code, "TOTAL_OVERFLOW");
  assert.equal(result.merchandiseSubtotalPence, null);
});

test("UI, storage and endpoint retain authority, accessibility and request-size boundaries", async () => {
  const [configurator, basketPage, provider, endpoint, server] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/components/catalogue/product-configurator.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/components/basket/basket-page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/components/basket/basket-provider.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/api/basket/validate/route.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/basket/server.ts"), "utf8"),
  ]);
  assert.match(configurator, /Add to basket/);
  assert.match(configurator, /quoteState !== "ready"/);
  assert.match(configurator, /aria-live="polite"/);
  assert.match(basketPage, /AbortController/);
  assert.match(basketPage, /requestSequence/);
  assert.match(basketPage, /Continue to delivery details/);
  assert.match(basketPage, /Resolve basket before checkout/);
  assert.match(basketPage, /disabled/);
  assert.match(provider, /localStorage/);
  assert.match(provider, /addEventListener\("storage"/);
  assert.match(provider, /useSyncExternalStore/);
  assert.match(endpoint, /isBasketRequestBodyTooLarge\(declaredLength\)/);
  assert.match(endpoint, /isBasketRequestBodyTooLarge\(rawBody\)/);
  assert.match(endpoint, /consumeProcessRateLimit/);
  assert.doesNotMatch(endpoint, /service[_-]?role/i);
  assert.match(server, /import "server-only"/);
  assert.match(server, /getProductDetailByCode/);
});
