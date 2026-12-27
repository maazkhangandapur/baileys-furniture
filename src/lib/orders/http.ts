import {
  InvalidOrderCreationRequestError,
  InvalidTurnstileTokenError,
  MAX_ORDER_REQUEST_BODY_CHARACTERS,
  isOrderRequestBodyTooLarge,
  parseOrderSubmissionRequest,
  type OrderCreationRequest,
} from "./contract.ts";
import {
  OrderPaymentVerificationError,
  OrderPersistenceError,
  OrderRateLimitUnavailableError,
} from "./errors.ts";
import {
  OrderPreparationError,
  type SafeOrderConfirmation,
} from "./foundation.ts";
import type { AtomicOrderCreateResult } from "./server.ts";
import type { TurnstileVerificationResult } from "./turnstile-verification.ts";

class OrderBodyTooLargeError extends Error {}

export type OrderPostRateLimitResult = Readonly<{
  allowed: boolean;
  retryAfterSeconds: number;
}>;

export type OrderPostDependencies = Readonly<{
  placementEnabled: boolean;
  expectedOrigin: string;
  verifySession: (request: Request) => string | null | Promise<string | null>;
  consumePreVerificationRateLimits: (
    sessionId: string,
    idempotencyKey: string,
  ) => Promise<OrderPostRateLimitResult>;
  verifyTurnstile: (token: string) => Promise<TurnstileVerificationResult>;
  consumeCustomerRateLimit: (email: string) => Promise<OrderPostRateLimitResult>;
  placeOrder: (
    request: OrderCreationRequest,
    sessionId?: string,
  ) => Promise<AtomicOrderCreateResult>;
}>;

function json(body: unknown, status: number, headers?: HeadersInit): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function failure(code: string, message: string, status: number): Response {
  return json({ ok: false, error: { code, message } }, status);
}

function rateLimited(retryAfterSeconds: number): Response {
  const retryAfter = Math.max(1, Math.ceil(retryAfterSeconds));
  return json(
    {
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many order attempts. Please wait before trying again.",
      },
    },
    429,
    { "Retry-After": String(retryAfter) },
  );
}

function preparationFailure(error: OrderPreparationError): Response {
  if (error.code === "PAYMENT_INTEGRATION_UNAVAILABLE") {
    return failure(
      error.code,
      "This basket requires advance payment. Please complete card payment at checkout.",
      409,
    );
  }
  if (error.code === "CASH_ON_DELIVERY_NOT_AVAILABLE") {
    return failure(
      error.code,
      "Cash on Delivery is not available for this basket.",
      409,
    );
  }
  if (error.code === "CHECKOUT_NOT_READY") {
    return failure(
      error.code,
      "Please review the basket, delivery address and customer details.",
      422,
    );
  }
  return failure(
    "ORDER_PLACEMENT_UNAVAILABLE",
    "The order could not be placed safely. Please try again.",
    503,
  );
}

function persistenceFailure(error: OrderPersistenceError): Response {
  if (error.code === "IDEMPOTENCY_CONFLICT") {
    return failure(
      "IDEMPOTENCY_CONFLICT",
      "This order attempt conflicts with an earlier request. Refresh checkout and try again.",
      409,
    );
  }
  if (error.code === "CATALOGUE_CHANGED") {
    return failure(
      "BASKET_CHANGED",
      "A basket item changed while the order was being placed. Review the basket and try again.",
      409,
    );
  }
  return failure(
    "ORDER_PLACEMENT_UNAVAILABLE",
    "The order result could not be confirmed. Retry without changing the checkout details.",
    503,
  );
}

function success(
  confirmation: SafeOrderConfirmation,
  outcome: AtomicOrderCreateResult["outcome"],
): Response {
  return json({ ok: true, confirmation }, outcome === "created" ? 201 : 200);
}

async function readBoundedBody(request: Request): Promise<string> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let byteLength = 0;
  let body = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    byteLength += value.byteLength;
    if (byteLength > MAX_ORDER_REQUEST_BODY_CHARACTERS) {
      await reader.cancel();
      throw new OrderBodyTooLargeError();
    }
    body += decoder.decode(value, { stream: true });
  }
  body += decoder.decode();
  return body;
}

export async function handleOrderPost(
  request: Request,
  dependencies: OrderPostDependencies,
): Promise<Response> {
  if (!dependencies.placementEnabled) {
    return failure(
      "ORDER_PLACEMENT_DISABLED",
      "Online order placement is temporarily disabled.",
      404,
    );
  }
  if (request.headers.get("origin") !== dependencies.expectedOrigin) {
    return failure("INVALID_ORIGIN", "The request origin is not allowed.", 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return failure("INVALID_REQUEST", "JSON is required.", 415);
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (isOrderRequestBodyTooLarge(declaredLength)) {
    return failure("INVALID_REQUEST", "The request is too large.", 413);
  }

  try {
    const rawBody = await readBoundedBody(request);
    if (isOrderRequestBodyTooLarge(rawBody)) {
      return failure("INVALID_REQUEST", "The request is too large.", 413);
    }
    const submission = parseOrderSubmissionRequest(JSON.parse(rawBody));
    const sessionId = await dependencies.verifySession(request);
    if (!sessionId) {
      return failure(
        "ORDER_SESSION_REQUIRED",
        "Secure order-session validation failed. Refresh checkout and try again.",
        403,
      );
    }

    const preVerificationLimit =
      await dependencies.consumePreVerificationRateLimits(
        sessionId,
        submission.order.idempotencyKey,
      );
    if (!preVerificationLimit.allowed) {
      return rateLimited(preVerificationLimit.retryAfterSeconds);
    }

    const turnstile = await dependencies.verifyTurnstile(
      submission.turnstileToken,
    );
    if (turnstile.status === "unavailable") {
      return failure(
        "ORDER_PROTECTION_UNAVAILABLE",
        "Order verification is temporarily unavailable. Please try again later.",
        503,
      );
    }
    if (turnstile.status !== "valid") {
      return failure(
        "HUMAN_VERIFICATION_FAILED",
        "The anti-bot verification was not accepted. Complete a new challenge and try again.",
        403,
      );
    }

    const customerLimit = await dependencies.consumeCustomerRateLimit(
      submission.order.guest.email,
    );
    if (!customerLimit.allowed) {
      return rateLimited(customerLimit.retryAfterSeconds);
    }

    const result = await dependencies.placeOrder(submission.order, sessionId);
    return success(result.confirmation, result.outcome);
  } catch (error) {
    if (error instanceof OrderBodyTooLargeError) {
      return failure("INVALID_REQUEST", "The request is too large.", 413);
    }
    if (error instanceof SyntaxError) {
      return failure(
        "INVALID_REQUEST",
        "The request body is not valid JSON.",
        400,
      );
    }
    if (error instanceof InvalidTurnstileTokenError) {
      return failure("HUMAN_VERIFICATION_REQUIRED", error.message, 403);
    }
    if (error instanceof InvalidOrderCreationRequestError) {
      return failure("INVALID_REQUEST", error.message, 400);
    }
    if (error instanceof OrderPaymentVerificationError) {
      return failure(error.code, error.message, 400);
    }
    if (error instanceof OrderPreparationError) {
      return preparationFailure(error);
    }
    if (error instanceof OrderPersistenceError) {
      return persistenceFailure(error);
    }
    if (error instanceof OrderRateLimitUnavailableError) {
      return failure(
        "ORDER_PROTECTION_UNAVAILABLE",
        "Order placement is temporarily unavailable. Please try again later.",
        503,
      );
    }
    return failure(
      "ORDER_PLACEMENT_UNAVAILABLE",
      "The order result could not be confirmed. Retry without changing the checkout details.",
      503,
    );
  }
}
