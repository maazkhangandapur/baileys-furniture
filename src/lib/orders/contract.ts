import type { CheckoutPreviewRequest } from "../checkout/contract.ts";
import {
  InvalidCheckoutRequestError,
  parseCheckoutPreviewRequest,
} from "../checkout/contract.ts";
import { InvalidBasketRequestError } from "../basket/validation-contract.ts";

const IDEMPOTENCY_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const MAX_ORDER_REQUEST_BODY_CHARACTERS = 100_000;

export type RequestedOrderPaymentMethod = "card";

export type OrderCreationRequest = CheckoutPreviewRequest &
  Readonly<{
    idempotencyKey: string;
    paymentMethod: RequestedOrderPaymentMethod;
    paymentIntentId: string;
  }>;

export class InvalidOrderCreationRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidOrderCreationRequestError";
  }
}

function invalid(message: string): never {
  throw new InvalidOrderCreationRequestError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isOrderRequestBodyTooLarge(value: string | number): boolean {
  const length = typeof value === "string" ? value.length : value;
  return Number.isFinite(length) && length > MAX_ORDER_REQUEST_BODY_CHARACTERS;
}

/**
 * Strict public contract for the Phase 6B guest order endpoint. Prices,
 * eligibility, payment state and totals are intentionally absent.
 */
export function parseOrderCreationRequest(value: unknown): OrderCreationRequest {
  if (!isRecord(value)) invalid("The order request must be a JSON object.");
  const allowed = new Set([
    "lines",
    "guest",
    "delivery",
    "assemblyLineIndexes",
    "idempotencyKey",
    "paymentMethod",
    "paymentIntentId",
  ]);
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    invalid("The order request contains an unsupported field.");
  }
  if (
    typeof value.idempotencyKey !== "string" ||
    !IDEMPOTENCY_KEY_PATTERN.test(value.idempotencyKey)
  ) {
    invalid("A version 4 UUID idempotency key is required.");
  }
  if (value.paymentMethod !== "card") {
    invalid("Only Card / Online orders are supported.");
  }
  if (
    typeof value.paymentIntentId !== "string" ||
    !/^pi_[a-zA-Z0-9]+$/.test(value.paymentIntentId)
  ) {
    invalid("A valid paymentIntentId is required for card orders.");
  }
  let checkout: CheckoutPreviewRequest;
  try {
    checkout = parseCheckoutPreviewRequest({
      lines: value.lines,
      guest: value.guest,
      delivery: value.delivery,
      assemblyLineIndexes: value.assemblyLineIndexes,
    });
  } catch (error) {
    if (
      error instanceof InvalidCheckoutRequestError ||
      error instanceof InvalidBasketRequestError
    ) {
      invalid(error.message);
    }
    throw error;
  }
  return {
    ...checkout,
    idempotencyKey: value.idempotencyKey.toLowerCase(),
    paymentMethod: "card",
    paymentIntentId: value.paymentIntentId.trim(),
  };
}
