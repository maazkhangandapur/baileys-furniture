import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { tryParsePoundsToPence } from "../src/lib/admin/catalogue-contract.ts";
import { buildCustomerOrdersOrFilter } from "../src/lib/orders/customer-orders-shared.ts";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function readFile(relativePath) {
  return fs.readFileSync(path.join(rootDir, relativePath), "utf8");
}

test("tryParsePoundsToPence safely parses valid prices and returns null for empty/partial inputs", () => {
  assert.equal(tryParsePoundsToPence(499), 49900);
  assert.equal(tryParsePoundsToPence("£299.50"), 29950);
  assert.equal(tryParsePoundsToPence("0"), 0);
  assert.equal(tryParsePoundsToPence(0), 0);

  // Inputs typical during live typing that must return null rather than throwing
  assert.equal(tryParsePoundsToPence(""), null);
  assert.equal(tryParsePoundsToPence("   "), null);
  assert.equal(tryParsePoundsToPence("299."), null);
  assert.equal(tryParsePoundsToPence("£"), null);
  assert.equal(tryParsePoundsToPence(".50"), null);
  assert.equal(tryParsePoundsToPence("12.345"), null);
  assert.equal(tryParsePoundsToPence("abc"), null);
  assert.equal(tryParsePoundsToPence(-10), null);
  assert.equal(tryParsePoundsToPence(Number.NaN), null);
});

test("buildCustomerOrdersOrFilter builds combined user_id and sanitized customer_email clauses", () => {
  const userId = "11111111-2222-4333-8444-555555555555";

  assert.equal(
    buildCustomerOrdersOrFilter({
      userId,
      email: "  Alice.Smith@Example.co.uk ",
    }),
    `user_id.eq.${userId},customer_email.ilike."alice.smith@example.co.uk"`,
  );

  assert.equal(
    buildCustomerOrdersOrFilter({ userId, email: null }),
    `user_id.eq.${userId}`,
  );

  assert.equal(
    buildCustomerOrdersOrFilter({
      userId: "not-a-uuid",
      email: "guest@example.com",
    }),
    'customer_email.ilike."guest@example.com"',
  );

  // Strips PostgREST filter delimiters
  assert.equal(
    buildCustomerOrdersOrFilter({
      userId: null,
      email: 'bad,"injected"(filter)@example.com',
    }),
    'customer_email.ilike."badinjectedfilter@example.com"',
  );

  assert.equal(buildCustomerOrdersOrFilter({ userId: null, email: "" }), null);
});

test("SQL migration 202612050003 backfills profile address columns, restores search_path, links orders.user_id, and updates order RPCs", () => {
  const sql = readFile(
    "supabase/migrations/202612050003_profiles_and_order_user_id.sql",
  );

  // Profiles address columns + hardened handle_new_user()
  assert.match(sql, /alter table public\.profiles/i);
  assert.match(sql, /add column if not exists address_line_1 text/i);
  assert.match(sql, /add column if not exists address_line_2 text/i);
  assert.match(sql, /add column if not exists town_city text/i);
  assert.match(sql, /add column if not exists postcode text/i);
  assert.match(
    sql,
    /create or replace function public\.handle_new_user\(\)[\s\S]*?security definer[\s\S]*?set search_path = ''/i,
  );

  // Orders user_id column, index, RLS, and service_role order_item_configurations SELECT
  assert.match(
    sql,
    /alter table public\.orders[\s\S]*?add column if not exists user_id uuid references auth\.users\(id\) on delete set null/i,
  );
  assert.match(
    sql,
    /create index if not exists orders_user_id_created_at_idx[\s\S]*?on public\.orders \(user_id, created_at desc\)/i,
  );
  assert.match(sql, /orders_customer_user_id_read/i);
  assert.match(sql, /user_id = auth\.uid\(\)/i);
  assert.match(
    sql,
    /grant select on table public\.order_item_configurations to service_role/i,
  );

  // RPC signature replacement & p_user_id support
  assert.match(
    sql,
    /drop function if exists public\.create_cod_order\(text, text, jsonb\)/i,
  );
  assert.match(
    sql,
    /drop function if exists public\.create_card_order\(text, text, jsonb, text\)/i,
  );
  assert.match(
    sql,
    /create or replace function public\.create_cod_order\([\s\S]*?p_user_id uuid default null/i,
  );
  assert.match(
    sql,
    /create or replace function public\.create_card_order\([\s\S]*?p_user_id uuid default null/i,
  );
  assert.match(
    sql,
    /revoke all on function public\.create_cod_order\(text, text, jsonb, uuid\) from public, anon, authenticated/i,
  );
  assert.match(
    sql,
    /grant execute on function public\.create_cod_order\(text, text, jsonb, uuid\) to service_role/i,
  );
  assert.match(
    sql,
    /revoke all on function public\.create_card_order\(text, text, jsonb, text, uuid\) from public, anon, authenticated/i,
  );
  assert.match(
    sql,
    /grant execute on function public\.create_card_order\(text, text, jsonb, text, uuid\) to service_role/i,
  );
});

test("Server order creation links authenticated user_id via supabase.auth.getUser() and customer order queries handle errors", () => {
  const ordersRoute = readFile("src/app/api/orders/route.ts");
  assert.match(ordersRoute, /resolveAuthenticatedOrderUserId/);
  assert.match(ordersRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(ordersRoute, /authenticatedUserId/);

  const persistence = readFile("src/lib/orders/persistence.server.ts");
  assert.match(persistence, /p_user_id:\s*userId\s*\?\?\s*null/);

  const customerOrders = readFile("src/lib/orders/customer-orders.server.ts");
  assert.match(customerOrders, /getCustomerOrdersWithStatus/);
  assert.match(customerOrders, /\.or\(orFilter\)/);
  assert.match(customerOrders, /primaryFailed && backendFailed/);
  assert.match(customerOrders, /We could not load your order history right now/);

  const accountOrdersPage = readFile("src/app/account/orders/page.tsx");
  assert.match(accountOrdersPage, /getCustomerOrdersWithStatus\(\{\s*userId:\s*user\.id,\s*email:\s*user\.email/);
  assert.match(accountOrdersPage, /ordersError/);
  assert.match(accountOrdersPage, /Unable to Load Order History/);

  const accountPage = readFile("src/app/account/page.tsx");
  assert.match(accountPage, /getCustomerOrdersWithStatus\(\{\s*userId:\s*user\.id,\s*email:\s*user\.email/);
  assert.match(accountPage, /ordersError/);
});

test("Admin catalogue, orders modal, delivery zones actions, and /admin/error.tsx prevent crashes and surface errors cleanly", () => {
  const catalogueDashboard = readFile(
    "src/components/admin/catalogue-dashboard.tsx",
  );
  assert.match(catalogueDashboard, /tryParsePoundsToPence/);
  assert.doesNotMatch(
    catalogueDashboard,
    /liveMinFromPrice === parsePoundsToPence\(/,
  );

  const ordersDashboard = readFile(
    "src/components/admin/orders-dashboard.tsx",
  );
  assert.match(ordersDashboard, /Dismiss error/);
  assert.match(ordersDashboard, /actionError && !inspectingOrder/);

  const deliveryActions = readFile(
    "src/app/admin/delivery-zones/actions.ts",
  );
  assert.match(deliveryActions, /export type DeliveryZoneActionState/);
  assert.doesNotMatch(deliveryActions, /\bthrow new Error\(/);
  assert.match(deliveryActions, /code === "23505"/);
  assert.match(deliveryActions, /revalidatePath\(ADMIN_PATH\)/);

  const deliveryDashboard = readFile(
    "src/components/admin/delivery-zone-dashboard.tsx",
  );
  assert.match(deliveryDashboard, /useActionState/);
  assert.match(deliveryDashboard, /ActionFeedback/);

  const adminError = readFile("src/app/admin/error.tsx");
  assert.match(adminError, /^"use client";/m);
  assert.match(adminError, /reset\(\)/);
  assert.match(adminError, /Try Again/);
  assert.match(adminError, /href="\/admin\/orders\/"/);
  assert.match(adminError, /error\.digest/);
});
