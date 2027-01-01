import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { assemblyOfferForProduct } from "../src/lib/checkout/assembly.ts";
import {
  InvalidCheckoutRequestError,
  isCheckoutRequestBodyTooLarge,
  parseCheckoutPreviewRequest,
} from "../src/lib/checkout/contract.ts";
import {
  calculateFloorHandlingCharge,
  evaluateDeliveryPostcode,
  normalizeUkPostcode,
} from "../src/lib/checkout/delivery.ts";
import { previewCheckoutAgainstCatalogue } from "../src/lib/checkout/engine.ts";
import {
  normalizeUkMobile,
  validateGuestDetails,
} from "../src/lib/checkout/guest.ts";
import {
  buildProductConfiguration,
  priceProductConfiguration,
} from "../src/lib/pricing/engine.ts";
import {
  createInitialConfigurationSelections,
  flattenSelectedOptionValueIds,
} from "../src/lib/pricing/configuration-state.ts";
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

const detailsByCode = new Map(products.map(detailForProduct).map((detail) => [detail.product.product_code, detail]));
const loader = async (code) => detailsByCode.get(code) ?? null;

function requestFor(code, quantity = 1) {
  const detail = detailsByCode.get(code);
  assert.ok(detail, `Missing ${code}`);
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

const validGuest = {
  fullName: "Alex Morgan",
  email: "alex@example.test",
  mobile: "07123 456789",
  addressLine1: "10 Example Street",
  addressLine2: "",
  townCity: "London",
  postcode: "sw1a1aa",
  deliveryInstructions: "",
};

const sw1aRule = {
  id: "00000000-0000-4000-8000-000000000101",
  matchType: "outward",
  normalizedPattern: "SW1A",
  decision: "allow",
  enabled: true,
};
const eligibleDelivery = async (postcode) =>
  evaluateDeliveryPostcode(postcode, [sw1aRule]);

function checkoutRequest(lines, overrides = {}) {
  return {
    lines,
    guest: validGuest,
    delivery: { floorNumber: 0, hasSuitableWorkingLift: false },
    assemblyLineIndexes: [],
    ...overrides,
  };
}

test("UK postcode and mobile normalization accept valid customer formats", () => {
  assert.equal(normalizeUkPostcode(" sw1a1aa "), "SW1A 1AA");
  assert.equal(normalizeUkPostcode("M1 1AE"), "M1 1AE");
  assert.equal(normalizeUkPostcode("WC2N5DU"), "WC2N 5DU");
  assert.equal(normalizeUkPostcode("EC1N8JT"), "EC1N 8JT");
  assert.equal(normalizeUkPostcode("EC1M3JB"), "EC1M 3JB");
  assert.equal(normalizeUkPostcode("not a postcode"), null);
  assert.equal(normalizeUkMobile("07123 456789"), "+447123456789");
  assert.equal(normalizeUkMobile("+44 (0) 7123 456789"), null);
  assert.equal(validateGuestDetails(validGuest).valid, true);
  assert.equal(
    validateGuestDetails({ ...validGuest, email: "invalid", mobile: "123" }).valid,
    false,
  );
});

test("delivery zones fail closed when unconfigured and match exact outward codes", () => {
  const denied = evaluateDeliveryPostcode("SW1A 1AA");
  assert.equal(denied.state, "unconfigured");
  assert.equal(denied.eligible, false);
  const allowed = evaluateDeliveryPostcode("SW1A 1AA", [sw1aRule]);
  assert.equal(allowed.state, "eligible");
  assert.equal(allowed.deliveryChargePence, 0);
  assert.match(allowed.message, /1–3 working days/);
  assert.doesNotMatch(allowed.message, /[ÂÃâ]/);
  assert.equal(
    denied.message,
    "Delivery coverage could not be confirmed. Please try again later or contact us.",
  );
  assert.equal(evaluateDeliveryPostcode("M1 1AE", [sw1aRule]).state, "ineligible");
});

test("floor handling is charged once per order and waived for ground floor or lift", () => {
  assert.equal(calculateFloorHandlingCharge(0, false), 0);
  assert.equal(calculateFloorHandlingCharge(1, false), 1_000);
  assert.equal(calculateFloorHandlingCharge(2, false), 2_000);
  assert.equal(calculateFloorHandlingCharge(3, false), 3_000);
  assert.equal(calculateFloorHandlingCharge(3, true), 0);
  assert.throws(() => calculateFloorHandlingCharge(-1, false), RangeError);
});

test("assembly mapping uses exact catalogue families and stable Millan codes", () => {
  const offer = (code) => {
    const detail = detailsByCode.get(code);
    return assemblyOfferForProduct({
      code,
      name: detail.product.name,
      section: detail.product.section,
      collection: detail.product.subcategory_collection,
    });
  };
  assert.equal(offer("BF-P020").unitChargePence, 2_000);
  assert.equal(offer("BF-P035").unitChargePence, 2_000);
  assert.equal(offer("BF-P041").unitChargePence, 4_000);
  assert.equal(offer("BF-P141").unitChargePence, 4_000);
  assert.equal(offer("BF-P165").unitChargePence, 4_000);
  assert.equal(offer("BF-P173").unitChargePence, 3_000);
  assert.equal(offer("BF-P136").unitChargePence, 5_000);
  assert.equal(offer("BF-P137").unitChargePence, 6_000);
  assert.equal(offer("BF-P138").unitChargePence, 6_000);
  assert.equal(offer("BF-P139").unitChargePence, 7_000);
  assert.equal(offer("BF-P140").unitChargePence, 8_000);
  assert.equal(offer("BF-P072"), null);
  assert.equal(offer("BF-P001"), null);
});

test("authoritative preview separates assembly and applies floor charge once", async () => {
  const request = checkoutRequest([requestFor("BF-P020", 2)], {
    delivery: { floorNumber: 3, hasSuitableWorkingLift: false },
    assemblyLineIndexes: [0],
  });
  const preview = await previewCheckoutAgainstCatalogue(request, loader, eligibleDelivery);
  assert.equal(preview.validationPassed, true);
  assert.equal(preview.readyForOrderCreation, false);
  assert.equal(preview.floorHandling.chargePence, 3_000);
  assert.equal(preview.assembly.technicianPaymentTotalPence, 4_000);
  assert.equal(preview.assembly.includedInWebsitePayment, false);
  assert.equal(
    preview.payment.websiteOrderPaymentTotalPence,
    preview.payment.merchandiseSubtotalPence + 3_000,
  );
  assert.notEqual(
    preview.payment.websiteOrderPaymentTotalPence,
    preview.payment.merchandiseSubtotalPence + 3_000 + 4_000,
  );
});

test("COD-only and mixed carts retain whole-basket payment policy", async () => {
  const cod = await previewCheckoutAgainstCatalogue(
    checkoutRequest([requestFor("BF-P020")]),
    loader,
    eligibleDelivery,
  );
  assert.equal(cod.payment.method, "cod_available");
  const mixed = await previewCheckoutAgainstCatalogue(
    checkoutRequest([requestFor("BF-P020"), requestFor("BF-P021")]),
    loader,
    eligibleDelivery,
  );
  assert.equal(mixed.payment.method, "advance_payment_required");
});

test("empty, invalid and assembly-ineligible baskets fail safely", async () => {
  const empty = await previewCheckoutAgainstCatalogue(checkoutRequest([]), loader, eligibleDelivery);
  assert.equal(empty.validationPassed, false);
  assert.equal(empty.payment.method, "not_ready");

  const ineligibleAssembly = await previewCheckoutAgainstCatalogue(
    checkoutRequest([requestFor("BF-P001")], { assemblyLineIndexes: [0] }),
    loader,
    eligibleDelivery,
  );
  assert.equal(ineligibleAssembly.validationPassed, false);
  assert.equal(ineligibleAssembly.errors[0].code, "ASSEMBLY_NOT_AVAILABLE");

  const valid = requestFor("BF-P041");
  const detail = detailsByCode.get("BF-P041");
  const sizeGroup = detail.options.find((group) => group.group_name === "Size");
  const king = sizeGroup.values.find((value) => value.value_key === "king_size");
  const sizeIds = new Set(sizeGroup.values.map((value) => value.id));
  const kingRequest = {
    ...valid,
    selectedOptionValueIds: valid.selectedOptionValueIds.filter((id) => !sizeIds.has(id)).concat(king.id),
  };
  const blockedKing = await previewCheckoutAgainstCatalogue(
    checkoutRequest([kingRequest]),
    loader,
    eligibleDelivery,
  );
  assert.equal(blockedKing.basket.lines[0].errors[0].code, "UNSUPPORTED_COMBINATION");

  const foreign = requestFor("BF-P001").selectedOptionValueIds[0];
  const injected = await previewCheckoutAgainstCatalogue(
    checkoutRequest([{ ...valid, selectedOptionValueIds: [...valid.selectedOptionValueIds, foreign] }]),
    loader,
    eligibleDelivery,
  );
  assert.equal(injected.basket.lines[0].errors[0].code, "UNKNOWN_SELECTION");
});

test("checkout contract accepts identifiers and fields only", () => {
  const valid = checkoutRequest([requestFor("BF-P020")]);
  assert.deepEqual(parseCheckoutPreviewRequest(valid), valid);
  assert.throws(
    () => parseCheckoutPreviewRequest({ ...valid, clientTotalPence: 1 }),
    InvalidCheckoutRequestError,
  );
  assert.throws(
    () => parseCheckoutPreviewRequest({ ...valid, assemblyLineIndexes: [0, 0] }),
    InvalidCheckoutRequestError,
  );
  assert.throws(
    () => parseCheckoutPreviewRequest({ ...valid, delivery: { floorNumber: 2.5, hasSuitableWorkingLift: false } }),
    InvalidCheckoutRequestError,
  );
  assert.equal(isCheckoutRequestBodyTooLarge("x".repeat(98_304)), false);
  assert.equal(isCheckoutRequestBodyTooLarge("x".repeat(98_305)), true);
});

test("checkout UI and endpoint keep PII ephemeral and have no order/payment side effects", async () => {
  const [component, endpoint, server, page, provider] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/components/checkout/guest-checkout.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/api/checkout/preview/route.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/checkout/server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/checkout/page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/components/basket/basket-provider.tsx"), "utf8"),
  ]);
  assert.match(component, /autoComplete="name"/);
  assert.match(component, /<fieldset/);
  assert.match(component, /aria-live="polite"/);
  assert.match(component, /AbortController/);
  assert.match(component, /Online ordering temporarily paused/);
  assert.match(component, /<button type="button" disabled/);
  assert.match(component, /Card \/ Online Payment/);
  assert.doesNotMatch(component, /Place Cash on Delivery order/);
  assert.doesNotMatch(component, /Phase 5A|payment-provider integration|gateway/i);
  assert.doesNotMatch(component, /[ÂÃâ]/);
  assert.doesNotMatch(component, /localStorage/);
  assert.match(endpoint, /consumeProcessRateLimit/);
  assert.match(endpoint, /isCheckoutRequestBodyTooLarge\(declaredLength\)/);
  assert.match(endpoint, /isCheckoutRequestBodyTooLarge\(rawBody\)/);
  assert.doesNotMatch(endpoint, /console\.(log|info|error)/);
  assert.doesNotMatch(endpoint, /service[_-]?role/i);
  assert.match(server, /import "server-only"/);
  assert.match(page, /robots: \{ index: false/);
  assert.match(provider, /localStorage/);
  assert.doesNotMatch(provider, /fullName|addressLine1|postcode|mobile/);
  assert.doesNotMatch(`${endpoint}\n${server}`, /insert\(|update\(|upsert\(|paymentIntent|createOrder/i);
});
