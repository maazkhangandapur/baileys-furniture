import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import nextConfig from "../next.config.ts";
import { handleOrderSessionPost } from "../src/lib/orders/session-http.ts";
import {
  orderSessionCookie,
  orderSessionCookieValue,
} from "../src/lib/orders/session-token.ts";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function readFile(relativePath) {
  return fs.readFileSync(path.join(rootDir, relativePath), "utf8");
}

test("handleOrderSessionPost reuses existing valid session without issuing a new cookie", async () => {
  const origin = "https://baileysfurniture.co.uk";
  let issuedCount = 0;

  const reusedResponse = await handleOrderSessionPost(
    new Request(`${origin}/api/orders/session/`, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: "__Host-bf-order-session=valid-token",
      },
    }),
    {
      placementEnabled: true,
      verifyExistingSession: () => "existing-session-id-A",
      getExpectedOrigin: () => origin,
      issueSession: () => {
        issuedCount += 1;
        return { cookie: "__Host-bf-order-session=new-token; Path=/; HttpOnly; Secure; SameSite=Strict" };
      },
    },
  );

  assert.equal(reusedResponse.status, 200);
  assert.deepEqual(await reusedResponse.json(), { ok: true, reused: true });
  assert.equal(reusedResponse.headers.get("set-cookie"), null);
  assert.equal(issuedCount, 0);

  const freshResponse = await handleOrderSessionPost(
    new Request(`${origin}/api/orders/session/`, {
      method: "POST",
      headers: { Origin: origin },
    }),
    {
      placementEnabled: true,
      verifyExistingSession: () => null,
      getExpectedOrigin: () => origin,
      issueSession: () => {
        issuedCount += 1;
        return { cookie: "__Host-bf-order-session=fresh-token; Path=/; HttpOnly; Secure; SameSite=Strict" };
      },
    },
  );

  assert.equal(freshResponse.status, 201);
  assert.deepEqual(await freshResponse.json(), { ok: true });
  assert.match(freshResponse.headers.get("set-cookie") ?? "", /fresh-token/);
  assert.equal(issuedCount, 1);

  const sessionRoute = readFile("src/app/api/orders/session/route.ts");
  assert.match(sessionRoute, /verifyExistingSession:\s*verifyOrderSession/);
});

test("orderSessionCookie supports plain HTTP localhost fallback while keeping __Host- Secure default", () => {
  const secureCookie = orderSessionCookie("tok123", 3600);
  assert.match(secureCookie, /^__Host-bf-order-session=tok123;/);
  assert.match(secureCookie, /;\s*Secure\b/);

  const localCookie = orderSessionCookie("tok123", 3600, { secure: false });
  assert.match(localCookie, /^bf-order-session=tok123;/);
  assert.doesNotMatch(localCookie, /;\s*Secure\b/);
  assert.match(localCookie, /;\s*HttpOnly\b/);
  assert.match(localCookie, /;\s*SameSite=Strict\b/);

  assert.equal(
    orderSessionCookieValue(
      new Request("http://localhost:3000/api/orders/", {
        headers: { cookie: "other=1; bf-order-session=localtok" },
      }),
    ),
    "localtok",
  );
  assert.equal(
    orderSessionCookieValue(
      new Request("https://baileysfurniture.co.uk/api/orders/", {
        headers: {
          cookie: "bf-order-session=localtok; __Host-bf-order-session=prodtok",
        },
      }),
    ),
    "prodtok",
  );
});

test("next.config.ts CSP allows Stripe telemetry origins m.stripe.network and r.stripe.com", async () => {
  const rules = await nextConfig.headers();
  const headerMap = new Map(rules[0].headers.map((h) => [h.key, h.value]));
  const csp = headerMap.get("Content-Security-Policy") ?? "";

  for (const directive of ["img-src", "connect-src", "frame-src"]) {
    const segment = csp
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(directive));
    assert.ok(segment, `Missing ${directive} in CSP`);
    assert.match(segment, /https:\/\/m\.stripe\.network/);
    assert.match(segment, /https:\/\/r\.stripe\.com/);
  }
});

test("checkout UI and Turnstile handle post-charge retry, redirect_status=processing, expiry reset, and tracking links", () => {
  const checkout = readFile("src/components/checkout/guest-checkout.tsx");
  assert.match(checkout, /succeededPaymentIntentId/);
  assert.match(checkout, /paidOrderRecovery/);
  assert.match(checkout, /Retry Order Confirmation \(No Additional Charge\)/);
  assert.match(checkout, /redirectParams\.redirectStatus === "processing"/);
  assert.match(checkout, /Payment processing — Ref:/);
  assert.match(checkout, /disabled=\{placing \|\| loading \|\| !orderSessionReady \|\| !turnstileToken\}/);
  assert.match(checkout, /href=\{`\/track-order\/\?ref=\$\{encodeURIComponent\(confirmation\.orderReference\)\}`\}/);
  assert.match(checkout, /pendingRedirect \|\|[\s\S]*processingRedirect \|\|[\s\S]*paidOrderRecovery/);

  const turnstile = readFile("src/components/checkout/turnstile-widget.tsx");
  assert.match(turnstile, /refreshExpiredToken/);
  assert.match(turnstile, /"expired-callback":\s*refreshExpiredToken/);
  assert.match(turnstile, /"timeout-callback":\s*refreshExpiredToken/);
  assert.match(turnstile, /window\.turnstile\.reset\(widgetId\.current\)/);

  const statusEmail = readFile("src/lib/email/templates/order-status-update.tsx");
  const confirmEmail = readFile("src/lib/email/templates/order-confirmation.tsx");
  assert.match(statusEmail, /\/track-order\/\?ref=/);
  assert.match(confirmEmail, /\/track-order\/\?ref=/);
});
