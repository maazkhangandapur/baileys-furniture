import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  issueOrderSessionToken,
  orderSessionCookie,
  orderSessionCookieValue,
  verifyOrderSessionToken,
} from "../src/lib/orders/session-token.ts";
import {
  TURNSTILE_SITEVERIFY_URL,
  verifyTurnstileToken,
} from "../src/lib/orders/turnstile-verification.ts";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const now = Date.parse("2026-10-21T12:00:00.000Z");
const turnstileConfig = {
  secretKey: "server-only-secret-key-not-a-test-credential",
  expectedHostname: "staging.baileys.example",
  expectedAction: "place_cod_order",
};

function providerResponse(overrides = {}) {
  return new Response(
    JSON.stringify({
      success: true,
      challenge_ts: new Date(now - 1_000).toISOString(),
      hostname: turnstileConfig.expectedHostname,
      action: turnstileConfig.expectedAction,
      "error-codes": [],
      ...overrides,
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

test("Turnstile Siteverify is server-side, exact and independent of client IP headers", async () => {
  let request;
  const result = await verifyTurnstileToken(
    "opaque-provider-token",
    turnstileConfig,
    {
      now: () => now,
      fetch: async (input, init) => {
        request = { input: String(input), init };
        return providerResponse();
      },
    },
  );
  assert.deepEqual(result, { status: "valid" });
  assert.equal(request.input, TURNSTILE_SITEVERIFY_URL);
  assert.equal(request.init.method, "POST");
  assert.equal(request.init.cache, "no-store");
  assert.equal(request.init.body.get("response"), "opaque-provider-token");
  assert.equal(request.init.body.get("secret"), turnstileConfig.secretKey);
  assert.equal(request.init.body.has("remoteip"), false);
});

test("forged, expired, replayed, wrong-host and wrong-action tokens fail closed", async () => {
  const cases = [
    providerResponse({ success: false, "error-codes": ["invalid-input-response"] }),
    providerResponse({
      challenge_ts: new Date(now - 5 * 60 * 1000 - 1).toISOString(),
    }),
    providerResponse({ success: false, "error-codes": ["timeout-or-duplicate"] }),
    providerResponse({ hostname: "attacker.example" }),
    providerResponse({ action: "different_action" }),
  ];

  for (const response of cases) {
    const result = await verifyTurnstileToken("token", turnstileConfig, {
      now: () => now,
      fetch: async () => response,
    });
    assert.deepEqual(result, { status: "invalid" });
  }
});

test("Turnstile provider and secret-configuration failures are unavailable", async () => {
  for (const fetchImplementation of [
    async () => new Response("upstream failed", { status: 503 }),
    async () => {
      throw new Error("network failed");
    },
    async () =>
      providerResponse({
        success: false,
        "error-codes": ["invalid-input-secret"],
      }),
  ]) {
    const result = await verifyTurnstileToken("token", turnstileConfig, {
      now: () => now,
      fetch: fetchImplementation,
    });
    assert.deepEqual(result, { status: "unavailable" });
  }
});

test("anonymous order sessions are random, signed, expiring and cookie hardened", () => {
  const secret = "a-server-only-session-secret-of-at-least-32-characters";
  const issued = issueOrderSessionToken(secret, 3600, {
    now: () => now,
    randomSessionId: () => "A".repeat(43),
  });
  assert.deepEqual(verifyOrderSessionToken(issued.token, secret, now), {
    sessionId: "A".repeat(43),
    expiresAt: now + 3_600_000,
  });
  assert.equal(
    verifyOrderSessionToken(`${issued.token.slice(0, -1)}x`, secret, now),
    null,
  );
  assert.equal(
    verifyOrderSessionToken(issued.token, secret, now + 3_600_000),
    null,
  );

  const cookie = orderSessionCookie(issued.token, 3600);
  assert.match(cookie, /^__Host-bf-order-session=/);
  assert.match(cookie, /; Path=\//);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; SameSite=Strict/);
  assert.doesNotMatch(cookie, /Domain=/i);
  assert.equal(
    orderSessionCookieValue(
      new Request("https://staging.baileys.example/api/orders/", {
        headers: { cookie: `unrelated=x; ${cookie.split(";")[0]}` },
      }),
    ),
    issued.token,
  );
});

test("order abuse controls retain keyed identities and no trusted-IP dependency", async () => {
  const [rateLimit, config, route, widget, checkout] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/lib/orders/rate-limit.server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/orders/config.server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/api/orders/route.ts"), "utf8"),
    readFile(
      path.join(repositoryRoot, "src/components/checkout/turnstile-widget.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src/components/checkout/guest-checkout.tsx"),
      "utf8",
    ),
  ]);

  assert.match(rateLimit, /createHmac\("sha256", secret\)/);
  assert.match(rateLimit, /"customer-email"/);
  assert.match(rateLimit, /"session"/);
  assert.match(rateLimit, /"idempotency"/);
  assert.match(rateLimit, /"global"/);
  assert.doesNotMatch(`${rateLimit}\n${config}`, /clientIpHeader|ORDER_CLIENT_IP_HEADER/);
  assert.match(route, /verifyOrderTurnstile/);
  assert.match(route, /verifyOrderSession/);
  assert.match(widget, /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/);
  assert.match(widget, /"expired-callback"/);
  assert.match(checkout, /turnstileToken/);
  assert.match(checkout, /turnstileWidget\.current\?\.reset\(\)/);
  assert.match(config, /NEXT_PUBLIC_TURNSTILE_SITE_KEY/);
  assert.match(config, /TURNSTILE_SECRET_KEY/);
  assert.match(config, /Cloudflare test credentials are not accepted/);
});
