import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import nextConfig from "../next.config.ts";
import { toSafeAdminActionError } from "../src/lib/admin/action-errors.ts";
import { normalizeSafeRedirectPath } from "../src/lib/auth/redirect.ts";
import { handleOrderSessionPost } from "../src/lib/orders/session-http.ts";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function readFile(relativePath) {
  return fs.readFileSync(path.join(rootDir, relativePath), "utf8");
}

test("next.config.ts serves production HTTP security headers and CSP across /:path*", async () => {
  assert.equal(typeof nextConfig.headers, "function");
  const rules = await nextConfig.headers();
  assert.equal(rules.length, 1);
  assert.equal(rules[0].source, "/:path*");

  const headerMap = new Map(rules[0].headers.map((h) => [h.key, h.value]));
  assert.equal(
    headerMap.get("Strict-Transport-Security"),
    "max-age=63072000; includeSubDomains; preload",
  );
  assert.equal(headerMap.get("X-Content-Type-Options"), "nosniff");
  assert.equal(headerMap.get("X-Frame-Options"), "SAMEORIGIN");
  assert.equal(
    headerMap.get("Referrer-Policy"),
    "strict-origin-when-cross-origin",
  );
  assert.equal(
    headerMap.get("Permissions-Policy"),
    "camera=(), microphone=(), geolocation=()",
  );

  const csp = headerMap.get("Content-Security-Policy");
  assert.ok(csp);
  assert.match(csp, /https:\/\/js\.stripe\.com/);
  assert.match(csp, /https:\/\/api\.stripe\.com/);
  assert.match(csp, /https:\/\/hooks\.stripe\.com/);
  assert.match(csp, /https:\/\/challenges\.cloudflare\.com/);
  assert.match(csp, /https:\/\/\*\.supabase\.co/);
});

test("normalizeSafeRedirectPath preserves query params and hashes while normalizing pathname trailing slashes", () => {
  assert.equal(normalizeSafeRedirectPath("/search?q=bed"), "/search/?q=bed");
  assert.equal(normalizeSafeRedirectPath("/search/?q=bed"), "/search/?q=bed");
  assert.equal(
    normalizeSafeRedirectPath("/account/orders#latest"),
    "/account/orders/#latest",
  );
  assert.equal(normalizeSafeRedirectPath("/"), "/");
  assert.equal(normalizeSafeRedirectPath("/checkout"), "/checkout/");

  // Open redirects and invalid values fall back cleanly
  assert.equal(normalizeSafeRedirectPath("https://evil.com/phish"), "/account/");
  assert.equal(normalizeSafeRedirectPath("//evil.com/phish"), "/account/");
  assert.equal(normalizeSafeRedirectPath("/\\evil.com"), "/account/");
  assert.equal(normalizeSafeRedirectPath("javascript:alert(1)"), "/account/");
  assert.equal(normalizeSafeRedirectPath(""), "/account/");
  assert.equal(normalizeSafeRedirectPath(null), "/account/");

  const callbackRoute = readFile("src/app/auth/callback/route.ts");
  const loginForm = readFile("src/components/auth/login-form.tsx");
  assert.match(callbackRoute, /normalizeSafeRedirectPath/);
  assert.match(loginForm, /normalizeSafeRedirectPath/);
});

test("client API POST fetches include trailing slashes and outdated unavailable copy is removed", () => {
  const configurator = readFile("src/components/catalogue/product-configurator.tsx");
  assert.match(configurator, /fetch\("\/api\/pricing\/quote\/"/);
  assert.doesNotMatch(configurator, /fetch\("\/api\/pricing\/quote"/);

  const basketPage = readFile("src/components/basket/basket-page.tsx");
  const ordersHttp = readFile("src/lib/orders/http.ts");
  const guestCheckout = readFile("src/components/checkout/guest-checkout.tsx");

  for (const source of [basketPage, ordersHttp, guestCheckout]) {
    assert.doesNotMatch(source, /not available yet/i);
    assert.doesNotMatch(source, /not yet available/i);
  }
});

test("SQL migration 202612060001 creates hot lookup indexes on orders and order_items", () => {
  const sql = readFile("supabase/migrations/202612060001_hot_lookup_indexes.sql");
  assert.match(
    sql,
    /create index if not exists orders_customer_email_lower_created_at_idx[\s\S]*?on public\.orders \(lower\(customer_email\), created_at desc\)/i,
  );
  assert.match(
    sql,
    /create index if not exists orders_status_created_at_idx[\s\S]*?on public\.orders \(status, created_at desc\)/i,
  );
  assert.match(
    sql,
    /create index if not exists order_items_product_id_idx[\s\S]*?on public\.order_items \(product_id\)/i,
  );
});

test("/api/orders/session enforces IP rate limit and returns 429 with Retry-After", async () => {
  const sessionRoute = readFile("src/app/api/orders/session/route.ts");
  assert.match(sessionRoute, /consumeProcessRateLimit/);
  assert.match(sessionRoute, /SESSION_RATE_LIMIT\s*=\s*30/);

  const origin = "https://baileysfurniture.co.uk";
  const req = new Request(`${origin}/api/orders/session/`, {
    method: "POST",
    headers: { Origin: origin },
  });

  const response = await handleOrderSessionPost(req, {
    placementEnabled: true,
    consumeRateLimit: () => true,
    getExpectedOrigin: () => origin,
    issueSession: () => ({ cookie: "unused" }),
  });

  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal((await response.json()).error.code, "RATE_LIMITED");
});

test("toSafeAdminActionError masks unexpected DB errors while keeping safe domain messages", () => {
  assert.equal(
    toSafeAdminActionError(
      new Error('Failed to update product: relation "public.products" violates constraint'),
      "Failed to update product. Please try again.",
    ),
    "Failed to update product. Please try again.",
  );

  assert.equal(
    toSafeAdminActionError(
      new Error("Stripe refund failed (internal sdk error). Order was not cancelled."),
      "Failed to update order status. Please try again.",
    ),
    "Stripe refund failed. Order was not cancelled.",
  );

  assert.equal(
    toSafeAdminActionError(
      new Error("Price must be a non-negative number."),
      "Failed to update product. Please try again.",
    ),
    "Price must be a non-negative number.",
  );

  const adminOrdersActions = readFile("src/app/admin/orders/actions.ts");
  const adminCatalogueActions = readFile("src/app/admin/catalogue/actions.ts");
  assert.match(adminOrdersActions, /toSafeAdminActionError/);
  assert.match(adminCatalogueActions, /toSafeAdminActionError/);
});
