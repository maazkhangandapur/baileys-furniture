import assert from "node:assert/strict";
import test from "node:test";

import {
  computeCustomerStats,
  formatOrderDate,
  formatPence,
  resolvePaymentBadge,
  resolveStatusStep,
} from "../src/lib/orders/customer-orders-shared.ts";

test("formatPence formats integer pence to British currency strings safely", () => {
  assert.equal(formatPence(0), "£0.00");
  assert.equal(formatPence(25000), "£250.00");
  assert.equal(formatPence(12999), "£129.99");
  assert.equal(formatPence(-50), "£0.00");
  assert.equal(formatPence(NaN), "£0.00");
});

test("resolveStatusStep maps order statuses to standard 4-stage fulfillment steps", () => {
  assert.deepEqual(resolveStatusStep("new"), {
    step: 1,
    label: "Order Confirmed & Queued",
  });
  assert.deepEqual(resolveStatusStep("confirmed"), {
    step: 2,
    label: "Handcrafting in Workshop",
  });
  assert.deepEqual(resolveStatusStep("delivered"), {
    step: 4,
    label: "Delivered to Room of Choice",
  });
  assert.deepEqual(resolveStatusStep("cancelled"), {
    step: 1,
    label: "Order Cancelled",
  });
});

test("resolvePaymentBadge accurately identifies Cash on Delivery with due amount", () => {
  const codBadge = resolvePaymentBadge(
    "cash_on_delivery",
    "cod_eligible",
    29900,
    "pending_collection",
  );
  assert.equal(codBadge.isCod, true);
  assert.equal(codBadge.amountDuePence, 29900);
  assert.equal(codBadge.label, "Cash on Delivery (£299.00 due on arrival)");

  const cardPaidBadge = resolvePaymentBadge(
    "card_online",
    "advance_payment_required",
    45000,
    "paid",
  );
  assert.equal(cardPaidBadge.isCod, false);
  assert.equal(cardPaidBadge.amountDuePence, 0);
  assert.equal(cardPaidBadge.label, "Paid in Full via Card");
});

test("computeCustomerStats correctly calculates totals, active orders, and default postcode", () => {
  const emptyStats = computeCustomerStats([]);
  assert.deepEqual(emptyStats, {
    totalOrders: 0,
    activeOrders: 0,
    defaultPostcode: null,
  });

  const mockOrders = [
    {
      id: "ord-1",
      orderReference: "BF-AAAA-BBBB-CCCC-DDDD",
      status: "confirmed",
      deliveryPostcode: "SW1A 1AA",
    },
    {
      id: "ord-2",
      orderReference: "BF-1111-2222-3333-4444",
      status: "delivered",
      deliveryPostcode: "M1 1AA",
    },
    {
      id: "ord-3",
      orderReference: "BF-5555-6666-7777-8888",
      status: "new",
      deliveryPostcode: "B1 1AA",
    },
  ];

  const stats = computeCustomerStats(mockOrders);
  assert.equal(stats.totalOrders, 3);
  assert.equal(stats.activeOrders, 2); // 'confirmed' and 'new'
  assert.equal(stats.defaultPostcode, "SW1A 1AA");
});

test("formatOrderDate returns formatted British date strings", () => {
  const formatted = formatOrderDate("2026-10-14T10:00:00.000Z");
  assert.match(formatted, /14 Oct(ober)? 2026/);
  assert.equal(formatOrderDate("invalid-date"), "invalid-date");
});
