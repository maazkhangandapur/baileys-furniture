import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { OrderPersistenceError, OrderRateLimitUnavailableError } from "../src/lib/orders/errors.ts";
import { OrderPreparationError } from "../src/lib/orders/foundation.ts";
import { handleOrderPost } from "../src/lib/orders/http.ts";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const expectedOrigin = "https://baileysfurniture.co.uk";
const optionValueId = "20000000-0000-4000-8000-000000000001";

function validBody(overrides = {}) {
  return {
    turnstileToken: "valid-turnstile-token",
    idempotencyKey: "40000000-0000-4000-8000-000000000001",
    paymentMethod: "cash_on_delivery",
    lines: [
      {
        productCode: "BF-P020",
        selectedOptionValueIds: [optionValueId],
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

function post(body = validBody(), headers = {}) {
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

function dependencies(overrides = {}) {
  return {
    placementEnabled: true,
    expectedOrigin,
    verifySession: async () => "signed-session-id",
    consumePreVerificationRateLimits: async () => ({ allowed: true, retryAfterSeconds: 60 }),
    verifyTurnstile: async () => ({ status: "valid" }),
    consumeCustomerRateLimit: async () => ({ allowed: true, retryAfterSeconds: 60 }),
    placeOrder: async () => ({
      outcome: "created",
      confirmation: {
        orderReference: "BF-A1B2-C3D4-E5F6-0123",
        status: "new",
        orderPaymentTotalPence: 32_000,
        assemblyTotalPence: 4_000,
      },
    }),
    ...overrides,
  };
}

test("feature gate defaults to a non-revealing disabled endpoint", async () => {
  let touched = false;
  const response = await handleOrderPost(
    post(),
    dependencies({
      placementEnabled: false,
      consumePreVerificationRateLimits: async () => {
        touched = true;
        return { allowed: true, retryAfterSeconds: 1 };
      },
    }),
  );
  assert.equal(response.status, 404);
  assert.equal(touched, false);
});

test("successful COD placement returns only the safe committed confirmation", async () => {
  let received;
  const response = await handleOrderPost(
    post(),
    dependencies({
      placeOrder: async (request) => {
        received = request;
        return dependencies().placeOrder(request);
      },
    }),
  );
  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.equal(received.paymentMethod, "cash_on_delivery");
  assert.deepEqual(Object.keys(payload.confirmation).sort(), [
    "assemblyTotalPence",
    "orderPaymentTotalPence",
    "orderReference",
    "status",
  ]);
  assert.doesNotMatch(
    JSON.stringify(payload),
    /Alex|example\.test|Example Street|07123|40000000|valid-turnstile-token/,
  );
});

test("invalid customer shapes and non-COD payment input never reach persistence", async () => {
  for (const body of [
    validBody({ guest: { ...validBody().guest, unexpected: "field" } }),
    validBody({ paymentMethod: "online" }),
    validBody({ clientTotalPence: 1 }),
  ]) {
    let placed = false;
    const response = await handleOrderPost(
      post(body),
      dependencies({
        placeOrder: async () => {
          placed = true;
          return dependencies().placeOrder();
        },
      }),
    );
    assert.equal(response.status, 400);
    assert.equal(placed, false);
  }
});

test("missing, invalid and unavailable human verification fails closed", async () => {
  let placed = false;
  const withoutToken = validBody();
  delete withoutToken.turnstileToken;
  const missing = await handleOrderPost(
    post(withoutToken),
    dependencies({
      placeOrder: async () => {
        placed = true;
        return dependencies().placeOrder();
      },
    }),
  );
  assert.equal(missing.status, 403);
  assert.equal((await missing.json()).error.code, "HUMAN_VERIFICATION_REQUIRED");

  const forged = await handleOrderPost(
    post(),
    dependencies({
      verifyTurnstile: async () => ({ status: "invalid" }),
      placeOrder: async () => {
        placed = true;
        return dependencies().placeOrder();
      },
    }),
  );
  assert.equal(forged.status, 403);
  assert.equal((await forged.json()).error.code, "HUMAN_VERIFICATION_FAILED");

  const unavailable = await handleOrderPost(
    post(),
    dependencies({ verifyTurnstile: async () => ({ status: "unavailable" }) }),
  );
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).error.code, "ORDER_PROTECTION_UNAVAILABLE");
  assert.equal(placed, false);
});

test("signed session and post-verification email limits are mandatory", async () => {
  let verified = false;
  const noSession = await handleOrderPost(
    post(),
    dependencies({
      verifySession: async () => null,
      verifyTurnstile: async () => {
        verified = true;
        return { status: "valid" };
      },
    }),
  );
  assert.equal(noSession.status, 403);
  assert.equal((await noSession.json()).error.code, "ORDER_SESSION_REQUIRED");
  assert.equal(verified, false);

  const emailDenied = await handleOrderPost(
    post(),
    dependencies({
      consumeCustomerRateLimit: async () => ({
        allowed: false,
        retryAfterSeconds: 91,
      }),
    }),
  );
  assert.equal(emailDenied.status, 429);
  assert.equal(emailDenied.headers.get("retry-after"), "91");
});

test("mixed baskets, invalid checkout state and catalogue races fail clearly", async () => {
  const cases = [
    [
      new OrderPreparationError("PAYMENT_INTEGRATION_UNAVAILABLE", "internal"),
      409,
      "advance payment",
    ],
    [new OrderPreparationError("CHECKOUT_NOT_READY", "internal"), 422, "review"],
    [new OrderPersistenceError("CATALOGUE_CHANGED", "internal"), 409, "changed"],
  ];
  for (const [error, status, message] of cases) {
    const response = await handleOrderPost(
      post(),
      dependencies({ placeOrder: async () => { throw error; } }),
    );
    assert.equal(response.status, status);
    assert.match((await response.json()).error.message, new RegExp(message, "i"));
  }
});

test("distributed limiter denial and outage fail before order preparation", async () => {
  let placed = false;
  const denied = await handleOrderPost(
    post(),
    dependencies({
      consumePreVerificationRateLimits: async () => ({ allowed: false, retryAfterSeconds: 73 }),
      placeOrder: async () => { placed = true; return dependencies().placeOrder(); },
    }),
  );
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.get("retry-after"), "73");
  assert.equal(placed, false);

  const unavailable = await handleOrderPost(
    post(),
    dependencies({
      consumePreVerificationRateLimits: async () => { throw new OrderRateLimitUnavailableError(); },
    }),
  );
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).error.code, "ORDER_PROTECTION_UNAVAILABLE");
});

test("origin and byte-size checks reject abusive requests before persistence", async () => {
  const wrongOrigin = post(validBody(), { origin: "https://attacker.example" });
  assert.equal(
    (await handleOrderPost(wrongOrigin, dependencies())).status,
    403,
  );

  let limited = false;
  const oversized = post(validBody(), { "content-length": "100001" });
  const response = await handleOrderPost(
    oversized,
    dependencies({
      consumePreVerificationRateLimits: async () => {
        limited = true;
        return { allowed: true, retryAfterSeconds: 1 };
      },
    }),
  );
  assert.equal(response.status, 413);
  assert.equal(limited, false);
});

test("same-key concurrent submissions can return one creation and safe replays", async () => {
  let inserts = 0;
  let committed;
  const verifiedTokens = [];
  const verifyTurnstile = async (token) => {
    verifiedTokens.push(token);
    return { status: "valid" };
  };
  const placeOrder = async () => {
    if (!committed) {
      committed = (async () => {
        await Promise.resolve();
        inserts += 1;
        return dependencies().placeOrder();
      })();
      return committed;
    }
    const created = await committed;
    return { ...created, outcome: "replayed" };
  };
  const responses = await Promise.all([
    handleOrderPost(
      post(validBody({ turnstileToken: "concurrent-token-1" })),
      dependencies({ placeOrder, verifyTurnstile }),
    ),
    handleOrderPost(
      post(validBody({ turnstileToken: "concurrent-token-2" })),
      dependencies({ placeOrder, verifyTurnstile }),
    ),
    handleOrderPost(
      post(validBody({ turnstileToken: "concurrent-token-3" })),
      dependencies({ placeOrder, verifyTurnstile }),
    ),
  ]);
  assert.equal(inserts, 1);
  assert.deepEqual(verifiedTokens.sort(), [
    "concurrent-token-1",
    "concurrent-token-2",
    "concurrent-token-3",
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 200, 201]);
});

test("Phase 6B migration is atomic, private, idempotent and distributed", async () => {
  const [
    migration,
    runtime,
    fixture,
    concurrencyGuide,
    route,
    persistence,
    checkout,
  ] = await Promise.all([
    readFile(
      path.join(repositoryRoot, "supabase/migrations/202610140001_cod_order_submission.sql"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "supabase/tests/orders_phase6b_runtime.sql"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "supabase/staging/phase6b_fixture.sql"),
      "utf8",
    ),
    readFile(
      path.join(
        repositoryRoot,
        "supabase/staging/phase6b_concurrent_idempotency.md",
      ),
      "utf8",
    ),
    readFile(path.join(repositoryRoot, "src/app/api/orders/route.ts"), "utf8"),
    readFile(
      path.join(repositoryRoot, "src/lib/orders/persistence.server.ts"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src/components/checkout/guest-checkout.tsx"),
      "utf8",
    ),
  ]);
  assert.match(migration, /^begin;[\s\S]*commit;\s*$/i);
  assert.match(migration, /create function public\.create_cod_order/i);
  assert.match(migration, /security definer[\s\S]*set search_path = ''/i);
  assert.match(migration, /set constraints[\s\S]*orders_snapshot_totals_check[\s\S]*immediate/i);
  assert.match(migration, /set constraints[\s\S]*orders_snapshot_totals_check[\s\S]*deferred/i);
  assert.doesNotMatch(migration, /set constraints all immediate/i);
  assert.match(migration, /orders_idempotency_key_hash_key/i);
  assert.match(migration, /orders_order_reference_key/i);
  assert.match(migration, /for reference_attempt in 1\.\.5 loop/i);
  assert.match(migration, /'replayed'::text/i);
  assert.match(migration, /create table public\.order_submission_rate_limits/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /into lock_acquired_at[\s\S]*clock_timestamp|greatest\([\s\S]*clock_timestamp/i);
  assert.doesNotMatch(migration, /statement_timestamp\(\)/i);
  assert.match(migration, /for update skip locked/i);
  assert.match(migration, /limit 100[\s\S]*for update skip locked/i);
  assert.match(migration, /lock table public\.delivery_zone_rules in share mode/i);
  assert.match(migration, /grant execute[\s\S]*to service_role/i);
  assert.match(migration, /revoke all on table public\.orders from service_role/i);
  assert.doesNotMatch(migration, /grant execute[\s\S]{0,150}to (anon|authenticated)/i);
  assert.doesNotMatch(migration, /grant (insert|update|delete|all)[\s\S]{0,150}to (anon|authenticated)/i);
  assert.doesNotMatch(route, /runtime\s*=\s*["']edge["']/i);
  assert.doesNotMatch(route, /console\.(log|info|warn|error)/);
  assert.match(persistence, /import "server-only"/);
  assert.doesNotMatch(persistence, /customerEmail|customerMobile|deliveryAddress/i);
  assert.match(runtime, /Atomic rollback left a partial invalid order/i);
  assert.match(runtime, /A same-payload retry created or returned the wrong order/i);
  assert.match(runtime, /An invalid floor charge was accepted/i);
  assert.match(runtime, /A nonexistent product configuration was accepted/i);
  assert.match(runtime, /A valid configuration and add-on source was not persisted/i);
  assert.match(runtime, /A nonexistent add-on price source was accepted/i);
  assert.match(runtime, /An unavailable product was accepted/i);
  assert.match(runtime, /A delivery-denied postcode was accepted/i);
  assert.match(runtime, /rollback;\s*$/i);
  assert.match(fixture, /REPLACE_WITH_BAILEYS_ORDERS_STAGING/);
  assert.match(fixture, /'BF-P998'::text/);
  assert.match(fixture, /'BF-PR9998'::text/);
  assert.match(fixture, /check_delivery_postcode\('SW1A1AA'::text\)/i);
  assert.doesNotMatch(fixture, /insert into public\.orders/i);
  assert.match(concurrencyGuide, /Session A[\s\S]*Session B/i);
  assert.match(concurrencyGuide, /creates and commits one synthetic order/i);
  assert.match(concurrencyGuide, /disable trigger user[\s\S]*enable trigger user/i);
  assert.doesNotMatch(`${migration}\n${runtime}\n${fixture}`, /```|\\\r?\n/);
  assert.match(checkout, /setConfirmation\(payload\.confirmation\);\s*clear\(\)/);
  assert.match(checkout, /ORDER_PLACEMENT|orderPlacementEnabled/i);
});
