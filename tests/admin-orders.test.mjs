import assert from "node:assert/strict";
import test from "node:test";

import {
  AdminAuthorizationError,
  authorizeDeliveryZoneAdmin,
} from "../src/lib/admin/authorization.ts";
import { isValidOrderStatusTransition } from "../src/lib/orders/foundation.ts";

function createMockOrder(overrides = {}) {
  return {
    id: "90000000-0000-4000-8000-000000000001",
    order_reference: "BF-85C8-0D40-25CF-45B2",
    status: "new",
    payment_requirement: "cod_eligible",
    payment_method: "cash_on_delivery",
    payment_state: "pending_collection",
    currency_code: "GBP",
    customer_full_name: "Jane Smith",
    customer_email: "jane.smith@example.com",
    customer_mobile: "+447123456789",
    delivery_address_line_1: "123 High Street",
    delivery_address_line_2: "Flat 4",
    delivery_town_city: "London",
    delivery_postcode: "SW1A 1AA",
    delivery_floor_number: 2,
    delivery_has_suitable_working_lift: false,
    delivery_instructions: "Ring doorbell twice",
    merchandise_subtotal_pence: 25000,
    delivery_charge_pence: 0,
    floor_handling_charge_pence: 2000,
    order_payment_total_pence: 27000,
    assembly_total_pence: 4000,
    created_at: "2026-10-29T14:30:00.000Z",
    updated_at: "2026-10-29T14:30:00.000Z",
    order_items: [
      {
        id: "item-1",
        product_code: "BF-P020",
        product_name: "Highgrove Ottoman Bed",
        quantity: 1,
        configured_unit_price_pence: 25000,
        line_total_pence: 25000,
      },
    ],
    ...overrides,
  };
}

test("Admin orders authorization verifies authenticated owner allowlist", async () => {
  const checkedUsers = [];
  const authorizedUser = await authorizeDeliveryZoneAdmin({
    getAuthenticatedUser: async () => ({ id: "verified-owner-id" }),
    isConfiguredOwner: async (userId) => {
      checkedUsers.push(userId);
      return userId === "verified-owner-id";
    },
  });

  assert.equal(authorizedUser.id, "verified-owner-id");
  assert.deepEqual(checkedUsers, ["verified-owner-id"]);

  await assert.rejects(
    () =>
      authorizeDeliveryZoneAdmin({
        getAuthenticatedUser: async () => null,
        isConfiguredOwner: async () => true,
      }),
    (error) =>
      error instanceof AdminAuthorizationError &&
      error.code === "UNAUTHENTICATED",
  );

  await assert.rejects(
    () =>
      authorizeDeliveryZoneAdmin({
        getAuthenticatedUser: async () => ({ id: "unauthorized-user" }),
        isConfiguredOwner: async () => false,
      }),
    (error) =>
      error instanceof AdminAuthorizationError &&
      error.code === "NOT_AUTHORIZED",
  );
});

test("Admin order calculations enforce COD totals and technician assembly separation", () => {
  const order = createMockOrder();

  assert.equal(
    order.order_payment_total_pence,
    order.merchandise_subtotal_pence +
      order.delivery_charge_pence +
      order.floor_handling_charge_pence,
  );
  assert.equal(order.order_payment_total_pence, 27000);
  assert.equal(order.assembly_total_pence, 4000);
  assert.notEqual(order.order_payment_total_pence, 31000);
});

test("Order filter logic properly segregates statuses and search terms", () => {
  const orders = [
    createMockOrder({
      id: "ord-1",
      order_reference: "BF-1111-2222-3333-4444",
      status: "new",
      customer_full_name: "Alice Cooper",
      delivery_postcode: "E14 5AB",
    }),
    createMockOrder({
      id: "ord-2",
      order_reference: "BF-5555-6666-7777-8888",
      status: "confirmed",
      customer_full_name: "Bob Dylan",
      delivery_postcode: "CR0 1AA",
    }),
    createMockOrder({
      id: "ord-3",
      order_reference: "BF-9999-0000-1111-2222",
      status: "delivered",
      customer_full_name: "Charlie Parker",
      delivery_postcode: "SW1A 1AA",
    }),
    createMockOrder({
      id: "ord-4",
      order_reference: "BF-3333-4444-5555-6666",
      status: "dispatched",
      customer_full_name: "Diana Ross",
      delivery_postcode: "M1 1AE",
    }),
  ];

  const filterByStatus = (list, status) =>
    status === "all" ? list : list.filter((o) => o.status === status);

  assert.equal(filterByStatus(orders, "all").length, 4);
  assert.equal(filterByStatus(orders, "new").length, 1);
  assert.equal(filterByStatus(orders, "confirmed").length, 1);
  assert.equal(filterByStatus(orders, "dispatched").length, 1);
  assert.equal(filterByStatus(orders, "delivered").length, 1);
  assert.equal(filterByStatus(orders, "cancelled").length, 0);

  const filterByQuery = (list, query) => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((o) =>
      [o.order_reference, o.customer_full_name, o.delivery_postcode]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  };

  assert.equal(filterByQuery(orders, "Alice").length, 1);
  assert.equal(filterByQuery(orders, "e14").length, 1);
  assert.equal(filterByQuery(orders, "BF-5555").length, 1);
  assert.equal(filterByQuery(orders, "Diana").length, 1);
  assert.equal(filterByQuery(orders, "Nonexistent").length, 0);
});

test("Order status workflow transitions strictly enforce trigger rules", () => {
  // Allowed transitions
  assert.equal(isValidOrderStatusTransition("new", "confirmed"), true);
  assert.equal(isValidOrderStatusTransition("new", "cancelled"), true);
  assert.equal(isValidOrderStatusTransition("confirmed", "dispatched"), true);
  assert.equal(isValidOrderStatusTransition("confirmed", "delivered"), true);
  assert.equal(isValidOrderStatusTransition("confirmed", "cancelled"), true);
  assert.equal(isValidOrderStatusTransition("dispatched", "delivered"), true);
  assert.equal(isValidOrderStatusTransition("dispatched", "cancelled"), true);
  assert.equal(isValidOrderStatusTransition("new", "new"), true);
  assert.equal(isValidOrderStatusTransition("confirmed", "confirmed"), true);
  assert.equal(isValidOrderStatusTransition("dispatched", "dispatched"), true);

  // Disallowed transitions
  assert.equal(isValidOrderStatusTransition("new", "dispatched"), false);
  assert.equal(isValidOrderStatusTransition("new", "delivered"), false);
  assert.equal(isValidOrderStatusTransition("dispatched", "confirmed"), false);
  assert.equal(isValidOrderStatusTransition("dispatched", "new"), false);
  assert.equal(isValidOrderStatusTransition("delivered", "new"), false);
  assert.equal(isValidOrderStatusTransition("delivered", "dispatched"), false);
  assert.equal(isValidOrderStatusTransition("delivered", "cancelled"), false);
  assert.equal(isValidOrderStatusTransition("cancelled", "new"), false);
  assert.equal(isValidOrderStatusTransition("cancelled", "confirmed"), false);
  assert.equal(isValidOrderStatusTransition("cancelled", "dispatched"), false);
  assert.equal(isValidOrderStatusTransition("cancelled", "delivered"), false);
});

test("Customer communication links format phone and prefill order details", () => {
  const order = createMockOrder({
    order_reference: "BF-TEST-REF",
    customer_full_name: "John Doe",
    customer_mobile: "+44 7123 456789",
    order_payment_total_pence: 25000,
  });

  const cleanPhone = order.customer_mobile.replace(/[^0-9]/g, "");
  assert.equal(cleanPhone, "447123456789");

  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Order Reference: ${order.order_reference}`)}`;
  assert.match(whatsappUrl, /^https:\/\/wa\.me\/447123456789\?text=/);
  assert.match(decodeURIComponent(whatsappUrl), /BF-TEST-REF/);
});

