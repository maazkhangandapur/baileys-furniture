import assert from "node:assert/strict";
import test from "node:test";
import Stripe from "stripe";

import { POST } from "../src/app/api/webhooks/stripe/route.ts";
import { handleStripeWebhookPost } from "../src/lib/orders/stripe-webhook.ts";

const TEST_WEBHOOK_SECRET = "whsec_test_secret_1234567890abcdef";
const stripe = new Stripe("sk_test_mock_key_for_testing_123456789", {
  apiVersion: "2026-10-28.endive",
});

function createSignedRequest({ body, secret = TEST_WEBHOOK_SECRET, omitSignature = false }) {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  const headers = new Headers();

  if (!omitSignature) {
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret,
    });
    headers.set("stripe-signature", signature);
  }

  return new Request("https://example.com/api/webhooks/stripe", {
    method: "POST",
    headers,
    body: payload,
  });
}

test("returns 400 when stripe-signature header is missing", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

  const req = createSignedRequest({
    body: { type: "payment_intent.succeeded" },
    omitSignature: true,
  });

  const res = await POST(req);
  assert.equal(res.status, 400);

  const json = await res.json();
  assert.equal(json.error, "Missing stripe-signature header.");
});

test("returns 400 when stripe-signature header is invalid", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

  const req = createSignedRequest({
    body: { type: "payment_intent.succeeded" },
    secret: "whsec_wrong_secret_key_that_fails_hmac",
  });

  const res = await POST(req);
  assert.equal(res.status, 400);

  const json = await res.json();
  assert.equal(json.error, "Webhook signature verification failed.");
});

test("returns 200 for unhandled event types", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

  const eventPayload = {
    id: "evt_test_unhandled_123",
    object: "event",
    type: "customer.created",
    data: {
      object: { id: "cus_123" },
    },
  };

  const req = createSignedRequest({ body: eventPayload });
  const res = await POST(req);

  assert.equal(res.status, 200);
  const json = await res.json();
  assert.deepEqual(json, { received: true });
});

test("returns 500 when STRIPE_WEBHOOK_SECRET is not configured", async () => {
  const originalSecret = process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.STRIPE_WEBHOOK_SECRET;

  try {
    const req = new Request("https://example.com/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "some-sig" },
      body: "{}",
    });
    const res = await POST(req);
    assert.equal(res.status, 500);
    const json = await res.json();
    assert.equal(json.error, "Stripe webhook secret is not configured.");
  } finally {
    process.env.STRIPE_WEBHOOK_SECRET = originalSecret;
  }
});

test("returns 500 without leaking DB errors when reconcile or fail RPC returns an error", async () => {
  const succeededEvent = {
    id: "evt_succeeded_1",
    object: "event",
    type: "payment_intent.succeeded",
    data: {
      object: {
        id: "pi_test_succeeded",
        metadata: { orderReference: "BF-1111-2222-3333-4444" },
      },
    },
  };

  const failedEvent = {
    id: "evt_failed_1",
    object: "event",
    type: "payment_intent.payment_failed",
    data: {
      object: {
        id: "pi_test_failed",
        metadata: { orderReference: "BF-1111-2222-3333-4444" },
      },
    },
  };

  // Reconcile RPC failure -> 500, no raw DB message leaked
  const reconcileErrRes = await handleStripeWebhookPost(
    createSignedRequest({ body: succeededEvent }),
    {
      webhookSecret: TEST_WEBHOOK_SECRET,
      constructEvent: (raw, sig, secret) =>
        stripe.webhooks.constructEvent(raw, sig, secret),
      getSupabaseAdmin: () => ({
        rpc: async () => ({
          error: { message: "secret postgres relation details" },
        }),
      }),
    },
  );
  assert.equal(reconcileErrRes.status, 500);
  const reconcileErrJson = await reconcileErrRes.json();
  assert.equal(reconcileErrJson.error, "Failed to reconcile order payment.");
  assert.doesNotMatch(reconcileErrJson.error, /postgres|relation/);

  // Fail RPC failure -> 500, no raw DB message leaked
  const failErrRes = await handleStripeWebhookPost(
    createSignedRequest({ body: failedEvent }),
    {
      webhookSecret: TEST_WEBHOOK_SECRET,
      constructEvent: (raw, sig, secret) =>
        stripe.webhooks.constructEvent(raw, sig, secret),
      getSupabaseAdmin: () => ({
        rpc: async () => ({
          error: { message: "secret postgres constraint details" },
        }),
      }),
    },
  );
  assert.equal(failErrRes.status, 500);
  const failErrJson = await failErrRes.json();
  assert.equal(failErrJson.error, "Failed to record payment failure.");
  assert.doesNotMatch(failErrJson.error, /postgres|constraint/);

  // Healthy RPCs return 200
  const calls = [];
  const okRes = await handleStripeWebhookPost(
    createSignedRequest({ body: failedEvent }),
    {
      webhookSecret: TEST_WEBHOOK_SECRET,
      constructEvent: (raw, sig, secret) =>
        stripe.webhooks.constructEvent(raw, sig, secret),
      getSupabaseAdmin: () => ({
        rpc: async (fn, args) => {
          calls.push({ fn, args });
          return { error: null };
        },
      }),
    },
  );
  assert.equal(okRes.status, 200);
  assert.deepEqual(calls, [
    {
      fn: "fail_stripe_order_payment",
      args: {
        p_payment_intent_id: "pi_test_failed",
        p_order_reference: "BF-1111-2222-3333-4444",
      },
    },
  ]);
});
