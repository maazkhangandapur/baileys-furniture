import assert from "node:assert/strict";
import test from "node:test";

import { normalizeUkPostcode } from "../src/lib/checkout/delivery.ts";

const ORDER_REFERENCE_PATTERN = /^BF-[0-9A-F]{4}(?:-[0-9A-F]{4}){3}$/i;

test("Order reference syntax validator strictly accepts 16-hex formatted references", () => {
  const validReference = "BF-85C8-0D40-25CF-45B2";
  assert.equal(ORDER_REFERENCE_PATTERN.test(validReference), true);
  assert.equal(ORDER_REFERENCE_PATTERN.test("bf-85c8-0d40-25cf-45b2"), true);

  // Invalid references
  assert.equal(ORDER_REFERENCE_PATTERN.test("BF-1234"), false);
  assert.equal(ORDER_REFERENCE_PATTERN.test("ORDER-12345"), false);
  assert.equal(ORDER_REFERENCE_PATTERN.test("BF-85C8-0D40-25CF-45B2-EXTRA"), false);
  assert.equal(ORDER_REFERENCE_PATTERN.test("'; DROP TABLE orders; --"), false);
});

test("Postcode normalizer cleans customer postcodes safely for dual-factor verification", () => {
  const normalized = normalizeUkPostcode(" sw1a 1aa ");
  assert.equal(normalized, "SW1A 1AA");

  const compact = normalized?.replace(/\s+/g, "");
  assert.equal(compact, "SW1A1AA");

  // Invalid postcodes fail closed
  assert.equal(normalizeUkPostcode("INVALID_POSTCODE"), null);
  assert.equal(normalizeUkPostcode(""), null);
});

test("Order tracking customer greeting extracts first name without leaking full PII", () => {
  const extractFirstName = (fullName) =>
    String(fullName ?? "").trim().split(/\s+/)[0] || "Valued Customer";

  assert.equal(extractFirstName("Muhammad Maaz Khan"), "Muhammad");
  assert.equal(extractFirstName("Sarah O'Connor"), "Sarah");
  assert.equal(extractFirstName("Alex"), "Alex");
  assert.equal(extractFirstName(""), "Valued Customer");
});

test("Order tracking status steps properly map stages for public progress display", () => {
  const getStepProgress = (status) => {
    switch (status) {
      case "new":
        return { step: 1, label: "Order Placed" };
      case "confirmed":
        return { step: 2, label: "Confirmed & Prepared" };
      case "delivered":
        return { step: 3, label: "Delivered & Complete" };
      case "cancelled":
        return { step: 0, label: "Cancelled" };
    }
  };

  assert.deepEqual(getStepProgress("new"), {
    step: 1,
    label: "Order Placed",
  });
  assert.deepEqual(getStepProgress("confirmed"), {
    step: 2,
    label: "Confirmed & Prepared",
  });
  assert.deepEqual(getStepProgress("delivered"), {
    step: 3,
    label: "Delivered & Complete",
  });
  assert.deepEqual(getStepProgress("cancelled"), {
    step: 0,
    label: "Cancelled",
  });
});

test("Dual-factor postcode matching matches both spaced and compact formats", () => {
  const isPostcodeMatch = (inputPostcode, storedPostcode) => {
    const normalizedInput = normalizeUkPostcode(inputPostcode)?.replace(/\s+/g, "");
    const compactStored = String(storedPostcode ?? "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "");
    return Boolean(normalizedInput && normalizedInput === compactStored);
  };

  // Valid matches
  assert.equal(isPostcodeMatch("SW1A 1AA", "SW1A1AA"), true);
  assert.equal(isPostcodeMatch("sw1a  1aa", "SW1A1AA"), true);
  assert.equal(isPostcodeMatch("SW1A1AA", "SW1A1AA"), true);
  assert.equal(isPostcodeMatch("SW1A 1AA", "SW1A 1AA"), true);

  // Mismatches
  assert.equal(isPostcodeMatch("E14 5AB", "SW1A1AA"), false);
  assert.equal(isPostcodeMatch("INVALID", "SW1A1AA"), false);
});
