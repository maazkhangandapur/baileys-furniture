import type { CheckoutPreviewRequest } from "../checkout/contract.ts";
import {
  InvalidCheckoutRequestError,
  parseCheckoutPreviewRequest,
} from "../checkout/contract.ts";
import { InvalidBasketRequestError } from "../basket/validation-contract.ts";

const IDEMPOTENCY_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const MAX_ORDER_REQUEST_BODY_CHARACTERS = 100_000;

export type RequestedOrderPaymentMethod = "cash_on_delivery" | "card";

export type OrderCreationRequest = CheckoutPreviewRequest &
  Readonly<{
    idempotencyKey: string;
    paymentMethod: RequestedOrderPaymentMethod;
    paymentIntentId?: string;
  }>;

export type OrderSubmissionRequest = Readonly<{
  order: OrderCreationRequest;
  turnstileToken: string;
}>;

export class InvalidOrderCreationRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidOrderCreationRequestError";
  }
}

export class InvalidTurnstileTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTurnstileTokenError";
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
  if (
    value.paymentMethod !== "cash_on_delivery" &&
    value.paymentMethod !== "card"
  ) {
    invalid("Only Cash on Delivery and Card orders are supported.");
  }
  if (
    value.paymentMethod === "card" &&
    (typeof value.paymentIntentId !== "string" ||
      !/^pi_[a-zA-Z0-9]+$/.test(value.paymentIntentId))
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
    paymentMethod: value.paymentMethod,
    ...(typeof value.paymentIntentId === "string"
      ? { paymentIntentId: value.paymentIntentId.trim() }
      : {}),
  };
}

export function parseOrderSubmissionRequest(value: unknown): OrderSubmissionRequest {
  if (!isRecord(value)) invalid("The order request must be a JSON object.");

  const token = value.turnstileToken;
  if (typeof token !== "string" || token.length === 0) {
    throw new InvalidTurnstileTokenError(
      "Complete the anti-bot verification before placing the order.",
    );
  }
  if (token.length > 2048 || /[\u0000-\u0020\u007f]/.test(token)) {
    throw new InvalidTurnstileTokenError(
      "The anti-bot verification response is invalid.",
    );
  }

  const orderValue = { ...value };
  delete orderValue.turnstileToken;
  return {
    order: parseOrderCreationRequest(orderValue),
    turnstileToken: token,
  };
}
