import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  InvalidOrderCreationRequestError,
  parseOrderCreationRequest,
} from "../src/lib/orders/contract.ts";
import {
  buildOrderSnapshotDraft,
  isValidOrderStatusTransition,
  OrderPreparationError,
  toSafeOrderConfirmation,
} from "../src/lib/orders/foundation.ts";
import { createOrderIdempotencyMetadata } from "../src/lib/orders/idempotency.ts";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationPath = path.join(
  repositoryRoot,
  "supabase/migrations/202610130003_orders_foundation.sql",
);

const optionGroupId = "10000000-0000-4000-8000-000000000001";
const optionValueId = "20000000-0000-4000-8000-000000000001";
const productId = "30000000-0000-4000-8000-000000000001";

function orderRequest(overrides = {}) {
  return {
    idempotencyKey: "40000000-0000-4000-8000-000000000001",
    paymentMethod: "card",
    paymentIntentId: "pi_3Lxxxx1234567890abcdef",
    lines: [
      {
        productCode: "BF-P020",
        selectedOptionValueIds: [optionValueId],
        optionValueQuantities: {},
        quantity: 2,
        companionItems: [],
      },
    ],
    guest: {
      fullName: " Alex Morgan ",
      email: "ALEX@EXAMPLE.TEST",
      mobile: "07123 456789",
      addressLine1: " 10 Example Street ",
      addressLine2: "",
      townCity: " London ",
      postcode: "sw1a 1aa",
      deliveryInstructions: "",
    },
    delivery: { floorNumber: 3, hasSuitableWorkingLift: false },
    assemblyLineIndexes: [0],
    ...overrides,
  };
}

function checkoutPreview(overrides = {}) {
  return {
    basket: {
      lines: [
        {
          index: 0,
          valid: true,
          product: {
            code: "BF-P020",
            name: "Example Divan Bed",
            canonicalPath: "/products/example-divan-bed/",
            section: "Beds",
            collection: "Divan Beds",
            availability: "available",
            codEligible: true,
          },
          signature: "authoritative-signature",
          selections: [
            {
              groupId: optionGroupId,
              groupCode: "BF-POG001",
              group: "Size",
              valueId: optionValueId,
              valueKey: "double",
              value: "Double",
              displayOrder: 1,
            },
          ],
          quote: {
            productId,
            productCode: "BF-P020",
            currencyCode: "GBP",
            selectedOptionValueIds: [optionValueId],
            basePrice: {
              sourceCode: "BF-PRICE001",
              key: "double",
              label: "Double",
              amountPence: 10_000,
            },
            adjustments: [
              {
                kind: "bed-addon",
                sourceCode: "BF-ADDON001",
                label: "Mattress — Standard",
                amountPence: 2_000,
                quantity: 1,
                totalPence: 2_000,
                scope: "product-unit",
                optionValueId,
              },
              {
                kind: "wardrobe-addon",
                sourceCode: "BF-WA001",
                label: "Matching bedside cabinet",
                amountPence: 5_000,
                quantity: 1,
                totalPence: 5_000,
                scope: "independent",
                optionValueId,
                relatedProductId: "50000000-0000-4000-8000-000000000001",
              },
            ],
            includedComponents: [],
            merchandiseUnitTotalPence: 12_000,
            quantity: 2,
            configuredProductSubtotalPence: 24_000,
            independentAddonsSubtotalPence: 5_000,
            merchandiseSubtotalPence: 29_000,
          },
          errors: [],
        },
      ],
      merchandiseSubtotalPence: 29_000,
      paymentState: "cod_eligible",
      readyForCheckout: true,
    },
    guest: { valid: true, fieldErrors: {} },
    delivery: {
      state: "eligible",
      eligible: true,
      normalizedPostcode: "SW1A 1AA",
      outwardCode: "SW1A",
      matchedRuleId: null,
      deliveryChargePence: 0,
      message: "Free delivery is available.",
    },
    floorHandling: {
      floorNumber: 3,
      hasSuitableWorkingLift: false,
      chargePence: 3_000,
      appliedOncePerOrder: true,
    },
    assembly: {
      availableLines: [],
      selectedLines: [
        {
          lineIndex: 0,
          productCode: "BF-P020",
          productName: "Example Divan Bed",
          quantity: 2,
          label: "Divan bed assembly",
          unitChargePence: 2_000,
          totalChargePence: 4_000,
          selected: true,
          paymentTiming: "pay_technician_after_completion",
        },
      ],
      technicianPaymentTotalPence: 4_000,
      includedInWebsitePayment: false,
    },
    payment: {
      basketState: "cod_eligible",
      method: "cod_available",
      merchandiseSubtotalPence: 29_000,
      deliveryChargePence: 0,
      floorHandlingChargePence: 3_000,
      websiteOrderPaymentTotalPence: 32_000,
      paymentCollectionAvailable: false,
    },
    errors: [],
    validationPassed: true,
    readyForOrderCreation: false,
    ...overrides,
  };
}

test("future order input is bounded to identifiers, customer data, and a v4 idempotency key", () => {
  const request = orderRequest();
  assert.deepEqual(parseOrderCreationRequest(request), {
    ...request,
    idempotencyKey: request.idempotencyKey.toLowerCase(),
  });
  assert.throws(
    () => parseOrderCreationRequest({ ...request, paymentMethod: "cash_on_delivery" }),
    InvalidOrderCreationRequestError,
  );
  assert.throws(
    () => parseOrderCreationRequest({ ...request, paymentMethod: "crypto" }),
    InvalidOrderCreationRequestError,
  );
  assert.throws(
    () => parseOrderCreationRequest({ ...request, paymentMethod: "online" }),
    InvalidOrderCreationRequestError,
  );
  assert.throws(
    () => parseOrderCreationRequest({ ...request, paymentIntentId: "invalid" }),
    InvalidOrderCreationRequestError,
  );
  assert.throws(
    () => parseOrderCreationRequest({ ...request, clientTotalPence: 1 }),
    InvalidOrderCreationRequestError,
  );
});

test("authoritative snapshots retain identifiers and exclude assembly from website payment", () => {
  const snapshot = buildOrderSnapshotDraft(orderRequest(), checkoutPreview());
  assert.equal(snapshot.order.status, "confirmed");
  assert.equal(snapshot.order.paymentMethod, "card");
  assert.equal(snapshot.order.paymentState, "paid");
  assert.equal(snapshot.order.merchandiseSubtotalPence, 29_000);
  assert.equal(snapshot.order.floorHandlingChargePence, 3_000);
  assert.equal(snapshot.order.orderPaymentTotalPence, 32_000);
  assert.equal(snapshot.order.assemblyTotalPence, 4_000);
  assert.notEqual(snapshot.order.orderPaymentTotalPence, 36_000);
  assert.equal(snapshot.order.customerEmail, "alex@example.test");
  assert.equal(snapshot.order.customerMobile, "+447123456789");
  assert.equal(snapshot.order.deliveryPostcode, "SW1A1AA");
  assert.deepEqual(snapshot.items[0].configurations[0], {
    displayOrder: 1,
    optionGroupId,
    optionGroupCode: "BF-POG001",
    optionGroupLabel: "Size",
    optionValueId,
    optionValueKey: "double",
    optionValueLabel: "Double",
    selectedQuantity: null,
  });
  assert.equal(snapshot.items[0].adjustments[0].quantity, 2);
  assert.equal(snapshot.items[0].adjustments[0].totalAmountPence, 4_000);
  assert.equal(snapshot.items[0].assembly.quantity, snapshot.items[0].quantity);
  assert.equal(snapshot.items[0].assembly.totalChargePence, 4_000);
});

test("Card payment is accepted across valid checkout previews and non-card methods are rejected", () => {
  const standardDraft = buildOrderSnapshotDraft(orderRequest(), checkoutPreview());
  assert.equal(standardDraft.order.paymentMethod, "card");
  assert.equal(standardDraft.order.paymentRequirement, "cod_eligible");

  const advanceDraft = buildOrderSnapshotDraft(
    orderRequest(),
    checkoutPreview({
      payment: {
        ...checkoutPreview().payment,
        basketState: "advance_payment_only",
        method: "advance_payment_required",
      },
    }),
  );
  assert.equal(advanceDraft.order.paymentMethod, "card");
  assert.equal(advanceDraft.order.paymentRequirement, "advance_payment_required");

  for (const rejectedMethod of ["cash_on_delivery", "online"]) {
    assert.throws(
      () =>
        buildOrderSnapshotDraft(
          orderRequest({ paymentMethod: rejectedMethod }),
          checkoutPreview(),
        ),
      (error) =>
        error instanceof OrderPreparationError &&
        error.code === "CASH_ON_DELIVERY_NOT_AVAILABLE",
    );
  }
});

test("invalid configuration, stock, delivery, and totals cannot produce a draft", () => {
  for (const failure of [
    { code: "UNKNOWN_SELECTION", message: "Invalid configuration." },
    { code: "OUT_OF_STOCK", message: "Out of stock." },
    { code: "DELIVERY_POSTCODE_INELIGIBLE", message: "Outside area." },
  ]) {
    assert.throws(
      () =>
        buildOrderSnapshotDraft(
          orderRequest(),
          checkoutPreview({ validationPassed: false, errors: [failure] }),
        ),
      (error) =>
        error instanceof OrderPreparationError &&
        error.code === "CHECKOUT_NOT_READY",
    );
  }
  assert.throws(
    () =>
      buildOrderSnapshotDraft(
        orderRequest(),
        checkoutPreview({
          payment: {
            ...checkoutPreview().payment,
            websiteOrderPaymentTotalPence: 32_001,
          },
        }),
      ),
    (error) =>
      error instanceof OrderPreparationError &&
      error.code === "INCONSISTENT_SNAPSHOT",
  );
});

test("idempotency metadata is deterministic, payload-bound, and contains no raw PII", () => {
  const request = orderRequest();
  const first = createOrderIdempotencyMetadata(request);
  const replay = createOrderIdempotencyMetadata(structuredClone(request));
  const changed = createOrderIdempotencyMetadata({
    ...request,
    guest: { ...request.guest, addressLine1: "Another address" },
  });
  assert.deepEqual(first, replay);
  assert.equal(first.idempotencyKeyHash.length, 64);
  assert.equal(first.requestFingerprint.length, 64);
  assert.notEqual(first.requestFingerprint, changed.requestFingerprint);
  assert.doesNotMatch(JSON.stringify(first), /Alex|Example Street|07123/);
});

test("status transitions implement only the agreed workflow", () => {
  assert.equal(isValidOrderStatusTransition("new", "confirmed"), true);
  assert.equal(isValidOrderStatusTransition("new", "cancelled"), true);
  assert.equal(isValidOrderStatusTransition("confirmed", "dispatched"), true);
  assert.equal(isValidOrderStatusTransition("confirmed", "delivered"), true);
  assert.equal(isValidOrderStatusTransition("confirmed", "cancelled"), true);
  assert.equal(isValidOrderStatusTransition("dispatched", "delivered"), true);
  assert.equal(isValidOrderStatusTransition("dispatched", "cancelled"), true);
  assert.equal(isValidOrderStatusTransition("new", "dispatched"), false);
  assert.equal(isValidOrderStatusTransition("new", "delivered"), false);
  assert.equal(isValidOrderStatusTransition("delivered", "confirmed"), false);
  assert.equal(isValidOrderStatusTransition("delivered", "dispatched"), false);
  assert.equal(isValidOrderStatusTransition("cancelled", "new"), false);
});

test("safe confirmation DTO isolates PII and internal order identifiers", () => {
  const confirmation = toSafeOrderConfirmation({
    orderReference: "BF-A1B2-C3D4-E5F6-0123",
    status: "new",
    orderPaymentTotalPence: 32_000,
    assemblyTotalPence: 4_000,
    customerEmail: "private@example.test",
    internalId: productId,
  });
  assert.deepEqual(Object.keys(confirmation).sort(), [
    "assemblyTotalPence",
    "orderPaymentTotalPence",
    "orderReference",
    "status",
  ]);
  assert.doesNotMatch(JSON.stringify(confirmation), /private|30000000/);
});

test("migration statically locks order data behind owner-only RLS and row constraints", async () => {
  const [sql, runtimeSql] = await Promise.all([
    readFile(migrationPath, "utf8"),
    readFile(
      path.join(repositoryRoot, "supabase/tests/orders_phase6a_runtime.sql"),
      "utf8",
    ),
  ]);
  assert.doesNotMatch(sql, /```|\\\r?\n/);
  assert.doesNotMatch(runtimeSql, /```|\\\r?\n/);
  assert.ok(
    sql.includes("customer_email ~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'"),
  );
  assert.ok(sql.includes("customer_mobile ~ '^\\+447[0-9]{9}$'"));
  for (const table of [
    "orders",
    "order_items",
    "order_item_configurations",
    "order_item_adjustments",
    "order_item_assembly",
    "order_status_events",
  ]) {
    assert.match(sql, new RegExp(`create table public\\.${table}\\b`, "i"));
    assert.match(
      sql,
      new RegExp(`alter table public\\.${table} enable row level security`, "i"),
    );
    assert.match(
      sql,
      new RegExp(`revoke all on table public\\.${table} from public, anon, authenticated`, "i"),
    );
  }
  assert.match(sql, /unique \(order_reference\)/i);
  assert.match(sql, /unique \(idempotency_key_hash\)/i);
  assert.match(
    sql,
    /unique nulls not distinct \(order_item_id, source_code, option_value_id\)/i,
  );
  assert.match(sql, /\^BF-\[0-9A-F\]\{4\}/);
  assert.match(sql, /order_payment_total_pence =[\s\S]*merchandise_subtotal_pence \+ delivery_charge_pence \+ floor_handling_charge_pence/i);
  assert.match(sql, /payment_timing = 'pay_technician_after_completion'/i);
  assert.match(
    sql,
    /stored_configured_subtotal::bigint <>[\s\S]*stored_base_unit::bigint \* stored_quantity[\s\S]*calculated_product_unit_adjustments/i,
  );
  assert.match(
    sql,
    /stored_independent_subtotal::bigint <>[\s\S]*calculated_independent_adjustments/i,
  );
  assert.match(sql, /assembly\.quantity <> stored_quantity/i);
  assert.match(sql, /create constraint trigger order_item_assembly_item_totals_check/i);
  assert.match(sql, /bool_and\(items\.cod_eligible_at_order\)/i);
  assert.match(
    sql,
    /calculated_all_cod[\s\S]*stored_payment_requirement <> 'cod_eligible'[\s\S]*not calculated_all_cod[\s\S]*stored_payment_requirement <> 'advance_payment_required'/i,
  );
  assert.match(sql, /set snapshot_locked = true/i);
  assert.match(sql, /create trigger orders_protect_snapshot/i);
  assert.match(sql, /create trigger order_items_protect_snapshot/i);
  assert.match(sql, /create trigger order_status_events_protect_history/i);
  assert.match(sql, /old\.order_id[\s\S]*new\.order_id/i);
  assert.match(sql, /old\.order_item_id[\s\S]*new\.order_item_id/i);
  assert.match(sql, /deferrable initially deferred/gi);
  assert.match(sql, /public\.is_delivery_zone_owner\(\)/g);
  assert.doesNotMatch(
    sql,
    /grant\s+(?:insert|update|delete|all)[\s\S]{0,160}\s+to\s+(?:anon|authenticated)/i,
  );
  assert.match(sql, /security definer[\s\S]*set search_path = ''/i);
  assert.match(sql, /revoke execute on function public\.record_order_status_event\(\) from public, anon, authenticated/i);
  assert.match(sql, /raise exception 'Invalid order status transition\.'/i);
  assert.doesNotMatch(sql, /insert\s+into\s+public\.orders/i);
  assert.match(runtimeSql, /null_duplicate_rejected/i);
  assert.match(runtimeSql, /value_duplicate_rejected/i);
  assert.match(runtimeSql, /Missing product-unit adjustment was accepted/i);
  assert.match(runtimeSql, /Missing independent adjustment was accepted/i);
  assert.match(runtimeSql, /Partial assembly quantity was accepted/i);
  assert.match(runtimeSql, /COD order accepted an advance-only item/i);
  assert.match(runtimeSql, /Item parent reassignment was accepted/i);
  assert.match(runtimeSql, /set local role anon/i);
  assert.match(runtimeSql, /set local role authenticated/i);
  assert.match(runtimeSql, /Runtime authorization tests require a configured disposable owner/i);
  assert.match(runtimeSql, /The configured owner cannot read public\.%/i);

  const runtimeItemCalls = [
    ...runtimeSql.matchAll(
      /(?<!create function )pg_temp\.create_runtime_item\(([^)]*)\)/gi,
    ),
  ];
  assert.equal(runtimeItemCalls.length, 11);
  for (const call of runtimeItemCalls) {
    const argumentsList = call[1].split(",").map((argument) => argument.trim());
    assert.equal(argumentsList.length, 7);
    assert.match(argumentsList[1], /^\d+::smallint$/i);
    assert.match(argumentsList[5], /^\d+::smallint$/i);
  }

  const runtimeOrderCalls = [
    ...runtimeSql.matchAll(
      /(?<!create function )pg_temp\.create_runtime_order\(([^)]*)\)/gi,
    ),
  ];
  assert.equal(runtimeOrderCalls.length, 13);
  for (const call of runtimeOrderCalls) {
    const argumentsList = call[1].split(",").map((argument) => argument.trim());
    if (argumentsList.length === 7) {
      assert.match(argumentsList[4], /^\d+::smallint$/i);
    }
  }

  assert.match(runtimeSql, /rollback;\s*$/i);
});

test("order preparation revalidates current catalogue data behind a transaction seam", async () => {
  const [server, apiFiles] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/lib/orders/server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/api/checkout/preview/route.ts"), "utf8"),
  ]);
  assert.match(server, /import "server-only"/);
  assert.match(server, /interface AtomicOrderRepository/);
  assert.match(server, /previewCurrentServerCheckout\(request\)/);
  assert.doesNotMatch(server, /\.from\("orders"\)|\.rpc\(/);
  assert.doesNotMatch(apiFiles, /prepareServerOrderTransaction|create_cod_order/);
});
