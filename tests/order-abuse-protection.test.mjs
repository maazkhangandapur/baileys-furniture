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

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const now = Date.parse("2026-10-21T12:00:00.000Z");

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
  const [rateLimit, config, route, checkout] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/lib/orders/rate-limit.server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/lib/orders/config.server.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/api/orders/route.ts"), "utf8"),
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
  assert.match(route, /verifyOrderSession/);
  assert.match(route, /verifyStripePaymentIntent/);
  assert.match(checkout, /orderSessionReady/);
  assert.match(checkout, /StripePaymentForm/);
  assert.doesNotMatch(config, /TURNSTILE_SECRET_KEY|NEXT_PUBLIC_TURNSTILE_SITE_KEY/);
});
