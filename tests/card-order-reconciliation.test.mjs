import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  InvalidOrderCreationRequestError,
  parseOrderCreationRequest,
} from "../src/lib/orders/contract.ts";
import { OrderPaymentVerificationError } from "../src/lib/orders/errors.ts";
import { buildOrderSnapshotDraft } from "../src/lib/orders/foundation.ts";
import { handleOrderPost } from "../src/lib/orders/http.ts";
import { handleCreatePaymentIntentPost } from "../src/lib/orders/payment-intent-http.ts";
import { verifyStripePaymentIntent } from "../src/lib/orders/payment-verification.ts";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const expectedOrigin = "https://baileysfurniture.co.uk";

function makePreview(overrides = {}) {
  return {
    basket: {
      lines: [
        {
          index: 0,
          valid: true,
          quantity: 1,
          product: {
            code: "BF-P020",
            name: "Example Bed",
            canonicalPath: "/products/example-bed/",
            section: "Beds",
            collection: "Divan Beds",
            availability: "available",
            codEligible: true,
          },
          signature: "sig",
          selections: [],
          quote: {
            productId: "30000000-0000-4000-8000-000000000001",
            productCode: "BF-P020",
            currencyCode: "GBP",
            selectedOptionValueIds: [],
            basePrice: {
              sourceCode: "BF-P020-BASE",
              key: "base",
              label: "Base",
              amountPence: 50_000,
            },
            adjustments: [],
            includedComponents: [],
            merchandiseUnitTotalPence: 50_000,
            quantity: 1,
            configuredProductSubtotalPence: 50_000,
            independentAddonsSubtotalPence: 0,
            merchandiseSubtotalPence: 50_000,
          },
          errors: [],
        },
      ],
      merchandiseSubtotalPence: 50_000,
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
      message: "Free delivery",
    },
    floorHandling: {
      floorNumber: 0,
      hasSuitableWorkingLift: false,
      chargePence: 0,
      appliedOncePerOrder: true,
    },
    assembly: {
      availableLines: [],
      selectedLines: [],
      technicianPaymentTotalPence: 0,
      includedInWebsitePayment: false,
    },
    payment: {
      basketState: "cod_eligible",
      method: "cod_available",
      merchandiseSubtotalPence: 50_000,
      deliveryChargePence: 0,
      floorHandlingChargePence: 0,
      websiteOrderPaymentTotalPence: 50_000,
      paymentCollectionAvailable: false,
    },
    errors: [],
    validationPassed: true,
    readyForOrderCreation: false,
    ...overrides,
  };
}

function validCheckoutPayload(overrides = {}) {
  return {
    lines: [
      {
        productCode: "BF-P020",
        selectedOptionValueIds: ["20000000-0000-4000-8000-000000000001"],
        optionValueQuantities: {},
        quantity: 1,
        companionItems: [],
      },
    ],
    guest: {
      fullName: "Alex Morgan",
      email: "alex@example.test",
      mobile: "07123 456789",
      addressLine1: "10 Example Street",
      addressLine2: "",
      townCity: "London",
      postcode: "SW1A 1AA",
      deliveryInstructions: "",
    },
    delivery: { floorNumber: 0, hasSuitableWorkingLift: false },
    assemblyLineIndexes: [],
    ...overrides,
  };
}

test("card payment order payload parsing accepts valid card details", () => {
  const payload = {
    idempotencyKey: "40000000-0000-4000-8000-000000000001",
    paymentMethod: "card",
    paymentIntentId: "pi_3Lxxxx1234567890abcdef",
    ...validCheckoutPayload(),
  };

  const parsed = parseOrderCreationRequest(payload);
  assert.equal(parsed.paymentMethod, "card");
  assert.equal(parsed.paymentIntentId, "pi_3Lxxxx1234567890abcdef");
  assert.equal(parsed.idempotencyKey, "40000000-0000-4000-8000-000000000001");
});

test("card payment order payload rejects missing or invalid paymentIntentId", () => {
  const base = {
    idempotencyKey: "40000000-0000-4000-8000-000000000001",
    paymentMethod: "card",
    ...validCheckoutPayload(),
  };

  assert.throws(
    () => parseOrderCreationRequest(base),
    InvalidOrderCreationRequestError,
  );
  assert.throws(
    () => parseOrderCreationRequest({ ...base, paymentIntentId: "not_a_pi_id" }),
    InvalidOrderCreationRequestError,
  );
  assert.throws(
    () => parseOrderCreationRequest({ ...base, paymentIntentId: "pi_123 456" }),
    InvalidOrderCreationRequestError,
  );
});

test("buildOrderSnapshotDraft sets confirmed status, card paymentMethod, paid state, and totals", () => {
  const cardReq = {
    idempotencyKey: "40000000-0000-4000-8000-000000000001",
    paymentMethod: "card",
    paymentIntentId: "pi_3Lxxxx1234567890abcdef",
    ...validCheckoutPayload(),
  };

  const snapshot = buildOrderSnapshotDraft(cardReq, makePreview());
  assert.equal(snapshot.order.status, "confirmed");
  assert.equal(snapshot.order.paymentMethod, "card");
  assert.equal(snapshot.order.paymentState, "paid");
  assert.equal(snapshot.order.orderPaymentTotalPence, 50_000);
  assert.equal(snapshot.totals.totalPence, 50_000);
});

test("verifyStripePaymentIntent enforces amount, status, currency, and orderSessionId metadata", () => {
  const expectedTotalPence = 50_000;
  const sessionId = "session-abc-123";

  const validIntent = {
    id: "pi_123",
    status: "succeeded",
    amount: 50_000,
    amount_received: 50_000,
    currency: "gbp",
    metadata: { orderSessionId: sessionId },
  };
  assert.deepEqual(
    verifyStripePaymentIntent(validIntent, expectedTotalPence, sessionId),
    { ok: true },
  );

  // Tampered lower amount
  const lower = verifyStripePaymentIntent(
    { ...validIntent, amount: 100, amount_received: 100 },
    expectedTotalPence,
    sessionId,
  );
  assert.equal(lower.ok, false);
  assert.equal(lower.code, "PAYMENT_AMOUNT_MISMATCH");

  // Amount received less than required amount
  const partial = verifyStripePaymentIntent(
    { ...validIntent, amount_received: 25_000 },
    expectedTotalPence,
    sessionId,
  );
  assert.equal(partial.ok, false);
  assert.equal(partial.code, "INVALID_PAYMENT_VERIFICATION");

  // Non-succeeded status
  const pending = verifyStripePaymentIntent(
    { ...validIntent, status: "requires_payment_method" },
    expectedTotalPence,
    sessionId,
  );
  assert.equal(pending.ok, false);
  assert.equal(pending.code, "INVALID_PAYMENT_VERIFICATION");

  // Wrong currency
  const usd = verifyStripePaymentIntent(
    { ...validIntent, currency: "usd" },
    expectedTotalPence,
    sessionId,
  );
  assert.equal(usd.ok, false);
  assert.equal(usd.code, "INVALID_PAYMENT_VERIFICATION");

  // Mismatched orderSessionId metadata
  const mismatchedSession = verifyStripePaymentIntent(
    { ...validIntent, metadata: { orderSessionId: "different-session" } },
    expectedTotalPence,
    sessionId,
  );
  assert.equal(mismatchedSession.ok, false);
  assert.equal(mismatchedSession.code, "INVALID_PAYMENT_VERIFICATION");
});

test("handleCreatePaymentIntentPost derives totalPence server-side and enforces security checks", async () => {
  function postIntent(body, headers = {}) {
    return new Request(`${expectedOrigin}/api/payment/create-intent/`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: expectedOrigin,
        ...headers,
      },
      body: JSON.stringify(body),
    });
  }

  function intentDeps(overrides = {}) {
    return {
      placementEnabled: true,
      expectedOrigin,
      isRateLimited: () => false,
      verifySession: async () => "verified-session-1",
      previewCheckout: async () => makePreview(),
      createStripeIntent: async () => ({ client_secret: "pi_secret_123" }),
      ...overrides,
    };
  }

  // Disabled endpoint returns 404
  assert.equal(
    (
      await handleCreatePaymentIntentPost(
        postIntent(validCheckoutPayload()),
        intentDeps({ placementEnabled: false }),
      )
    ).status,
    404,
  );

  // Missing or wrong origin returns 403
  assert.equal(
    (
      await handleCreatePaymentIntentPost(
        new Request(`${expectedOrigin}/api/payment/create-intent/`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(validCheckoutPayload()),
        }),
        intentDeps(),
      )
    ).status,
    403,
  );

  // Rate limit returns 429
  assert.equal(
    (
      await handleCreatePaymentIntentPost(
        postIntent(validCheckoutPayload()),
        intentDeps({ isRateLimited: () => true }),
      )
    ).status,
    429,
  );

  // Rejects client-supplied amount field
  const clientAmountResp = await handleCreatePaymentIntentPost(
    postIntent({ ...validCheckoutPayload(), amount: 100 }),
    intentDeps(),
  );
  assert.equal(clientAmountResp.status, 400);

  // Uses server-computed websiteOrderPaymentTotalPence and verified session metadata
  let createdParams = null;
  const okResp = await handleCreatePaymentIntentPost(
    postIntent(validCheckoutPayload()),
    intentDeps({
      createStripeIntent: async (params) => {
        createdParams = params;
        return { client_secret: "pi_secret_ok" };
      },
    }),
  );
  assert.equal(okResp.status, 200);
  assert.equal(createdParams.amount, 50_000);
  assert.equal(createdParams.currency, "gbp");
  assert.equal(createdParams.metadata.orderSessionId, "verified-session-1");

  // Redacts raw Stripe error messages
  const errResp = await handleCreatePaymentIntentPost(
    postIntent(validCheckoutPayload()),
    intentDeps({
      createStripeIntent: async () => {
        throw new Error("sk_live_secret_internal_stripe_detail");
      },
    }),
  );
  assert.equal(errResp.status, 502);
  const errJson = await errResp.json();
  assert.doesNotMatch(errJson.error, /sk_live|internal_stripe/);
});

test("card orders flow through handleOrderPost enforcing Turnstile, session, and payment errors", async () => {
  const cardOrderBody = {
    turnstileToken: "valid-turnstile-token",
    idempotencyKey: "40000000-0000-4000-8000-000000000001",
    paymentMethod: "card",
    paymentIntentId: "pi_3Lxxxx1234567890abcdef",
    ...validCheckoutPayload(),
  };

  function postOrder(body = cardOrderBody, headers = {}) {
    return new Request(`${expectedOrigin}/api/orders/`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: expectedOrigin,
        ...headers,
      },
      body: JSON.stringify(body),
    });
  }

  function orderDeps(overrides = {}) {
    return {
      placementEnabled: true,
      expectedOrigin,
      verifySession: async () => "verified-session-1",
      consumePreVerificationRateLimits: async () => ({
        allowed: true,
        retryAfterSeconds: 60,
      }),
      verifyTurnstile: async () => ({ status: "valid" }),
      consumeCustomerRateLimit: async () => ({
        allowed: true,
        retryAfterSeconds: 60,
      }),
      placeOrder: async () => ({
        outcome: "created",
        confirmation: {
          orderReference: "BF-A1B2-C3D4-E5F6-0123",
          status: "confirmed",
          orderPaymentTotalPence: 50_000,
          assemblyTotalPence: 0,
        },
      }),
      ...overrides,
    };
  }

  // Missing Origin fails closed (403)
  const missingOriginResp = await handleOrderPost(
    new Request(`${expectedOrigin}/api/orders/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cardOrderBody),
    }),
    orderDeps(),
  );
  assert.equal(missingOriginResp.status, 403);

  // Missing Turnstile fails closed (403)
  const noTurnstile = { ...cardOrderBody };
  delete noTurnstile.turnstileToken;
  const noTurnstileResp = await handleOrderPost(
    postOrder(noTurnstile),
    orderDeps(),
  );
  assert.equal(noTurnstileResp.status, 403);

  // Payment mismatch maps to HTTP 400 (not 503)
  const mismatchResp = await handleOrderPost(
    postOrder(),
    orderDeps({
      placeOrder: async () => {
        throw new OrderPaymentVerificationError(
          "PAYMENT_AMOUNT_MISMATCH",
          "Payment amount mismatch.",
        );
      },
    }),
  );
  assert.equal(mismatchResp.status, 400);
  assert.equal((await mismatchResp.json()).error.code, "PAYMENT_AMOUNT_MISMATCH");

  // Card success returns 201 and forwards sessionId
  let receivedSessionId = null;
  const okResp = await handleOrderPost(
    postOrder(),
    orderDeps({
      placeOrder: async (_req, sessionId) => {
        receivedSessionId = sessionId;
        return orderDeps().placeOrder(_req, sessionId);
      },
    }),
  );
  assert.equal(okResp.status, 201);
  assert.equal(receivedSessionId, "verified-session-1");
});

test("additive migration 202612050001 fixes create_card_order schema and reconcile immutability", async () => {
  const sql = await readFile(
    path.join(
      repositoryRoot,
      "supabase/migrations/202612050001_fix_stripe_card_rpc_and_reconciliation.sql",
    ),
    "utf8",
  );

  assert.match(sql, /create or replace function public\.create_card_order/i);
  assert.match(sql, /'adjustmentKind'/);
  assert.match(sql, /'material_adjustment'/);
  assert.match(sql, /'bed_addon'/);
  assert.match(sql, /'wardrobe_addon'/);
  assert.match(sql, /insert into public\.order_item_adjustments\s*\([^)]*adjustment_kind/i);
  assert.match(sql, /set constraints[\s\S]*orders_snapshot_totals_check[\s\S]*immediate/i);
  assert.doesNotMatch(sql, /shared_option_price_adjustments|adjustment_type|price_adjustment_pence/);

  const reconcileMatch = sql.match(
    /create or replace function public\.reconcile_stripe_order_payment[\s\S]*?commit;/i,
  );
  assert.ok(reconcileMatch);
  assert.doesNotMatch(reconcileMatch[0], /payment_method\s*=\s*'card'/i);
});
