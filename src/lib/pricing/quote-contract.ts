import type { ProductPricingRequest } from "./engine.ts";

const PRODUCT_CODE_PATTERN = /^BF-P[0-9]{3}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_KEYS = new Set([
  "productCode",
  "selectedOptionValueIds",
  "optionValueQuantities",
  "quantity",
]);

export class InvalidQuoteRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidQuoteRequestError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalid(message: string): never {
  throw new InvalidQuoteRequestError(message);
}

export function parseQuoteRequest(value: unknown): ProductPricingRequest {
  if (!isRecord(value)) invalid("The quote request must be a JSON object.");
  if (Object.keys(value).some((key) => !ALLOWED_KEYS.has(key))) {
    invalid("The quote request contains an unsupported field.");
  }
  if (
    typeof value.productCode !== "string" ||
    !PRODUCT_CODE_PATTERN.test(value.productCode)
  ) {
    invalid("A valid product code is required.");
  }
  if (
    !Array.isArray(value.selectedOptionValueIds) ||
    value.selectedOptionValueIds.length > 64 ||
    !value.selectedOptionValueIds.every(
      (id): id is string => typeof id === "string" && UUID_PATTERN.test(id),
    )
  ) {
    invalid("Option selections must be a bounded list of stable identifiers.");
  }
  if (
    !Number.isSafeInteger(value.quantity) ||
    (value.quantity as number) < 1 ||
    (value.quantity as number) > 99
  ) {
    invalid("Quantity must be an integer between 1 and 99.");
  }

  let optionValueQuantities: Record<string, number> | undefined;
  if (value.optionValueQuantities !== undefined) {
    if (!isRecord(value.optionValueQuantities)) {
      invalid("Option quantities must be an object.");
    }
    const entries = Object.entries(value.optionValueQuantities);
    if (
      entries.length > 64 ||
      entries.some(
        ([id, quantity]) =>
          !UUID_PATTERN.test(id) ||
          !Number.isSafeInteger(quantity) ||
          (quantity as number) < 1 ||
          (quantity as number) > 99,
      )
    ) {
      invalid("Option quantities must use selected identifiers and values from 1 to 99.");
    }
    optionValueQuantities = Object.fromEntries(entries) as Record<string, number>;
  }

  return {
    productCode: value.productCode,
    selectedOptionValueIds: value.selectedOptionValueIds,
    ...(optionValueQuantities ? { optionValueQuantities } : {}),
    quantity: value.quantity as number,
  };
}
