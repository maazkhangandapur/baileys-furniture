import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { executeOrderStatusTransition } from "../src/lib/admin/order-status-transition.ts";
import {
  CHECKOUT_3DS_DRAFT_MAX_AGE_MS,
  parseCheckoutRedirectDraft,
  parseStripeRedirectParams,
  serializeCheckoutRedirectDraft,
} from "../src/lib/checkout/redirect-recovery.ts";
import { resolvePaymentBadge } from "../src/lib/orders/customer-orders-shared.ts";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function readFile(relativePath) {
  return fs.readFileSync(path.join(rootDir, relativePath), "utf8");
}

const SAMPLE_ORDER_ID = "11111111-2222-4333-8444-555555555555";
const SAMPLE_IDEMPOTENCY_KEY = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

test("resolvePaymentBadge prioritizes refunded and card/online states over cod_eligible fallback", () => {
  assert.deepEqual(
    resolvePaymentBadge("card", "cod_eligible", 29900, "paid"),
    {
      label: "Paid in Full via Card",
      isCod: false,
      amountDuePence: 0,
    },
  );

  assert.deepEqual(
    resolvePaymentBadge("online", "cod_eligible", 29900, "paid"),
    {
      label: "Paid in Full via Card",
      isCod: false,
      amountDuePence: 0,
    },
  );

  const refundedBadge = resolvePaymentBadge("card", "cod_eligible", 45000, "refunded");
  assert.equal(refundedBadge.isCod, false);
  assert.equal(refundedBadge.amountDuePence, 0);
  assert.match(refundedBadge.label, /Refunded/i);

  assert.deepEqual(
    resolvePaymentBadge("cash_on_delivery", "cod_eligible", 29900, "cod_due"),
    {
      label: "Cash on Delivery (£299.00 due on arrival)",
      isCod: true,
      amountDuePence: 29900,
    },
  );
});

test("executeOrderStatusTransition refunds paid card order via Stripe with idempotency key before marking cancelled + refunded", async () => {
  const callSequence = [];

  const result = await executeOrderStatusTransition(
    SAMPLE_ORDER_ID,
    "cancelled",
    {
      async fetchOrder(orderId) {
        callSequence.push(["fetch", orderId]);
        return {
          id: orderId,
          order_reference: "BF-20261205-0001",
          status: "confirmed",
          customer_full_name: "Alice Bailey",
          customer_email: "alice@example.co.uk",
          delivery_postcode: "OX1 1AA",
          order_payment_total_pence: 89900,
          payment_method: "card",
          payment_state: "paid",
          payment_intent_id: "pi_3ABCdef123456",
        };
      },
      async createStripeRefund(params) {
        callSequence.push(["stripeRefund", params]);
      },
      async markCardOrderCancelledAndRefunded(orderId) {
        callSequence.push(["dbCancelRefund", orderId]);
      },
      async transitionOrderStatus(orderId, nextStatus) {
        callSequence.push(["dbTransition", orderId, nextStatus]);
      },
    },
  );

  assert.deepEqual(callSequence, [
    ["fetch", SAMPLE_ORDER_ID],
    [
      "stripeRefund",
      {
        paymentIntentId: "pi_3ABCdef123456",
        idempotencyKey: `refund-order-${SAMPLE_ORDER_ID}`,
      },
    ],
    ["dbCancelRefund", SAMPLE_ORDER_ID],
  ]);

  assert.equal(result.success, true);
  assert.equal(result.fromStatus, "confirmed");
  assert.equal(result.toStatus, "cancelled");
  assert.equal(result.paymentState, "refunded");
  assert.equal(result.refunded, true);
});

test("executeOrderStatusTransition aborts cleanly without mutating DB if Stripe refund fails", async () => {
  let dbMutated = false;

  await assert.rejects(
    executeOrderStatusTransition(SAMPLE_ORDER_ID, "cancelled", {
      async fetchOrder(orderId) {
        return {
          id: orderId,
          order_reference: "BF-20261205-0002",
          status: "new",
          customer_full_name: "Alice Bailey",
          customer_email: "alice@example.co.uk",
          delivery_postcode: "OX1 1AA",
          order_payment_total_pence: 49900,
          payment_method: "online",
          payment_state: "paid",
          payment_intent_id: "pi_fail123",
        };
      },
      async createStripeRefund() {
        throw new Error("Stripe API timeout");
      },
      async markCardOrderCancelledAndRefunded() {
        dbMutated = true;
      },
      async transitionOrderStatus() {
        dbMutated = true;
      },
    }),
    /Stripe refund failed \(Stripe API timeout\)\. Order was not cancelled\./,
  );

  assert.equal(dbMutated, false);
});

test("executeOrderStatusTransition rejects paid card cancellation when payment_intent_id is missing", async () => {
  let stripeCalled = false;
  let dbMutated = false;

  await assert.rejects(
    executeOrderStatusTransition(SAMPLE_ORDER_ID, "cancelled", {
      async fetchOrder(orderId) {
        return {
          id: orderId,
          order_reference: "BF-20261205-0003",
          status: "new",
          customer_full_name: "Alice Bailey",
          customer_email: "alice@example.co.uk",
          delivery_postcode: "OX1 1AA",
          order_payment_total_pence: 49900,
          payment_method: "card",
          payment_state: "paid",
          payment_intent_id: null,
        };
      },
      async createStripeRefund() {
        stripeCalled = true;
      },
      async markCardOrderCancelledAndRefunded() {
        dbMutated = true;
      },
      async transitionOrderStatus() {
        dbMutated = true;
      },
    }),
    /missing its Stripe payment intent ID/,
  );

  assert.equal(stripeCalled, false);
  assert.equal(dbMutated, false);
});

test("executeOrderStatusTransition skips Stripe refund for COD cancellation and non-cancel card transitions", async () => {
  let stripeCalled = false;
  let dbTransitioned = [];

  const codResult = await executeOrderStatusTransition(
    SAMPLE_ORDER_ID,
    "cancelled",
    {
      async fetchOrder(orderId) {
        return {
          id: orderId,
          order_reference: "BF-20261205-0004",
          status: "confirmed",
          customer_full_name: "Bob Smith",
          customer_email: "bob@example.co.uk",
          delivery_postcode: "OX2 2BB",
          order_payment_total_pence: 32000,
          payment_method: "cash_on_delivery",
          payment_state: "cod_due",
          payment_intent_id: null,
        };
      },
      async createStripeRefund() {
        stripeCalled = true;
      },
      async markCardOrderCancelledAndRefunded() {
        throw new Error("Should not be called for COD");
      },
      async transitionOrderStatus(orderId, nextStatus) {
        dbTransitioned.push([orderId, nextStatus]);
      },
    },
  );

  assert.equal(stripeCalled, false);
  assert.deepEqual(dbTransitioned, [[SAMPLE_ORDER_ID, "cancelled"]]);
  assert.equal(codResult.refunded, false);
  assert.equal(codResult.paymentState, "cod_due");

  dbTransitioned = [];
  const cardDeliveryResult = await executeOrderStatusTransition(
    SAMPLE_ORDER_ID,
    "delivered",
    {
      async fetchOrder(orderId) {
        return {
          id: orderId,
          order_reference: "BF-20261205-0005",
          status: "dispatched",
          customer_full_name: "Claire Jones",
          customer_email: "claire@example.co.uk",
          delivery_postcode: "OX3 3CC",
          order_payment_total_pence: 65000,
          payment_method: "card",
          payment_state: "paid",
          payment_intent_id: "pi_delivered123",
        };
      },
      async createStripeRefund() {
        stripeCalled = true;
      },
      async markCardOrderCancelledAndRefunded() {
        throw new Error("Should not be called for delivery");
      },
      async transitionOrderStatus(orderId, nextStatus) {
        dbTransitioned.push([orderId, nextStatus]);
      },
    },
  );

  assert.equal(stripeCalled, false);
  assert.deepEqual(dbTransitioned, [[SAMPLE_ORDER_ID, "delivered"]]);
  assert.equal(cardDeliveryResult.refunded, false);
  assert.equal(cardDeliveryResult.paymentState, "paid");
});

test("3DS redirect recovery helpers validate drafts and Stripe return params", () => {
  const now = 1_750_000_000_000;
  const draft = {
    lines: [{ slug: "sample-sofa", quantity: 1 }],
    guest: {
      fullName: "Alice Bailey",
      email: "alice@example.co.uk",
      mobile: "07700900123",
      addressLine1: "10 High Street",
      addressLine2: "",
      townCity: "Oxford",
      postcode: "OX1 1AA",
      deliveryInstructions: "Ring bell",
    },
    floorNumber: 0,
    hasSuitableWorkingLift: false,
    assemblyLineIndexes: [],
    idempotencyKey: SAMPLE_IDEMPOTENCY_KEY,
    savedAt: now,
  };

  const serialized = serializeCheckoutRedirectDraft(draft);
  assert.deepEqual(parseCheckoutRedirectDraft(serialized, now + 5_000), draft);

  // Expired draft
  assert.equal(
    parseCheckoutRedirectDraft(
      serialized,
      now + CHECKOUT_3DS_DRAFT_MAX_AGE_MS + 1,
    ),
    null,
  );

  // Invalid idempotency key or empty lines
  assert.equal(
    parseCheckoutRedirectDraft(
      JSON.stringify({ ...draft, idempotencyKey: "not-a-uuid" }),
      now,
    ),
    null,
  );
  assert.equal(
    parseCheckoutRedirectDraft(JSON.stringify({ ...draft, lines: [] }), now),
    null,
  );
  assert.equal(parseCheckoutRedirectDraft("{broken-json", now), null);

  // Stripe redirect URL query params
  assert.deepEqual(
    parseStripeRedirectParams(
      "?payment_intent=pi_3XYZabc123&payment_intent_client_secret=pi_3XYZ_secret&redirect_status=succeeded",
    ),
    {
      paymentIntentId: "pi_3XYZabc123",
      redirectStatus: "succeeded",
    },
  );
  assert.equal(parseStripeRedirectParams("?payment_intent=bad&redirect_status=succeeded"), null);
  assert.equal(parseStripeRedirectParams("?payment_intent=pi_3XYZabc123"), null);
});

test("SQL migration 202612050002 defines owner-checked SECURITY DEFINER cancel_and_refund_card_order RPC", () => {
  const sql = readFile("supabase/migrations/202612050002_admin_card_order_refund.sql");
  assert.match(sql, /create or replace function public\.cancel_and_refund_card_order\(/i);
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /is_delivery_zone_owner\(\)/i);
  assert.match(sql, /status = 'cancelled'/i);
  assert.match(sql, /payment_state = 'refunded'/i);
  assert.match(sql, /revoke all on function public\.cancel_and_refund_card_order\(uuid\) from public, anon/i);
  assert.match(sql, /grant execute on function public\.cancel_and_refund_card_order\(uuid\) to authenticated, service_role/i);
});

test("Email, Tracking, Account, Admin UI, and Checkout enforce card labels, refund warnings, and 3DS recovery", () => {
  const confirmationEmail = readFile("src/lib/email/templates/order-confirmation.tsx");
  assert.match(confirmationEmail, /Paid by Card/);
  assert.match(confirmationEmail, /Total Paid/);
  assert.match(confirmationEmail, /Cash on Delivery \(COD\)/);

  const statusEmail = readFile("src/lib/email/templates/order-status-update.tsx");
  assert.match(statusEmail, /Stripe refund is processed automatically/i);

  const trackingServer = readFile("src/lib/orders/tracking.server.ts");
  assert.match(trackingServer, /payment_method,\s*payment_state/);

  const trackingCard = readFile("src/components/orders/order-tracking-card.tsx");
  assert.match(trackingCard, /timeZone:\s*"Europe\/London"/);
  assert.match(trackingCard, /Paid by Card/);
  assert.match(trackingCard, /Total Paid/);
  assert.match(trackingCard, /Total Refunded/);

  const adminDashboard = readFile("src/components/admin/orders-dashboard.tsx");
  assert.match(adminDashboard, /Total Order Revenue/);
  assert.match(adminDashboard, /confirmOrderCancellation/);
  assert.match(adminDashboard, /Stripe refund/i);
  assert.match(adminDashboard, /Mark Delivered/);

  const guestCheckout = readFile("src/components/checkout/guest-checkout.tsx");
  assert.match(guestCheckout, /handleBeforeStripeConfirm/);
  assert.match(guestCheckout, /parseStripeRedirectParams/);
  assert.match(guestCheckout, /invalidateCurrentReview/);
  assert.match(guestCheckout, /activeClientSecret/);
  assert.match(guestCheckout, /isReviewCurrent/);
  assert.doesNotMatch(guestCheckout, /Online payment is not yet available\./);
});
