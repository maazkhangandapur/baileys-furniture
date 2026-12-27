import {
  InvalidCheckoutRequestError,
  isCheckoutRequestBodyTooLarge,
  MAX_CHECKOUT_BODY_CHARACTERS,
  parseCheckoutPreviewRequest,
  type CheckoutPreviewRequest,
} from "../checkout/contract.ts";
import type { CheckoutPreviewResult } from "../checkout/engine.ts";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_STRIPE_GBP_PENCE = 30;

class PaymentIntentBodyTooLargeError extends Error {}

export type CreatePaymentIntentDependencies = Readonly<{
  placementEnabled: boolean;
  expectedOrigin: string;
  isRateLimited: (request: Request) => boolean;
  verifySession: (request: Request) => string | null | Promise<string | null>;
  previewCheckout: (
    request: CheckoutPreviewRequest,
  ) => Promise<CheckoutPreviewResult>;
  createStripeIntent: (params: {
    amount: number;
    currency: "gbp";
    receipt_email?: string;
    metadata: { orderSessionId: string };
  }) => Promise<{ client_secret: string | null }>;
}>;

function json(body: unknown, status = 200, headers?: HeadersInit): Response {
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
    if (byteLength > MAX_CHECKOUT_BODY_CHARACTERS) {
      await reader.cancel();
      throw new PaymentIntentBodyTooLargeError();
    }
    body += decoder.decode(value, { stream: true });
  }
  body += decoder.decode();
  return body;
}

export async function handleCreatePaymentIntentPost(
  request: Request,
  dependencies: CreatePaymentIntentDependencies,
): Promise<Response> {
  if (!dependencies.placementEnabled) {
    return json(
      { error: "Online order placement is not available." },
      404,
    );
  }

  if (request.headers.get("origin") !== dependencies.expectedOrigin) {
    return json({ error: "The request origin is not allowed." }, 403);
  }

  if (dependencies.isRateLimited(request)) {
    return json(
      {
        error:
          "Too many payment initialization requests. Please wait a moment and try again.",
      },
      429,
      { "Retry-After": "60" },
    );
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json({ error: "JSON is required." }, 415);
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (isCheckoutRequestBodyTooLarge(declaredLength)) {
    return json({ error: "The request is too large." }, 413);
  }

  try {
    const rawBody = await readBoundedBody(request);
    if (isCheckoutRequestBodyTooLarge(rawBody)) {
      return json({ error: "The request is too large." }, 413);
    }

    const checkoutRequest = parseCheckoutPreviewRequest(JSON.parse(rawBody));

    const sessionId = await dependencies.verifySession(request);
    if (!sessionId) {
      return json(
        {
          error:
            "Secure order-session validation failed. Refresh checkout and try again.",
        },
        403,
      );
    }

    const email = checkoutRequest.guest.email.trim();
    if (email.length === 0 || email.length > 254 || !EMAIL_PATTERN.test(email)) {
      return json(
        { error: "A valid customer email address is required for card payment." },
        422,
      );
    }

    const preview = await dependencies.previewCheckout(checkoutRequest);
    const totalPence = preview.payment.websiteOrderPaymentTotalPence;

    if (
      !preview.validationPassed ||
      totalPence === null ||
      !Number.isSafeInteger(totalPence) ||
      totalPence < MIN_STRIPE_GBP_PENCE
    ) {
      return json(
        {
          error:
            preview.errors[0]?.message ??
            "Please review basket, guest, and delivery details before payment.",
        },
        422,
      );
    }

    const paymentIntent = await dependencies.createStripeIntent({
      amount: totalPence,
      currency: "gbp",
      receipt_email: email,
      metadata: { orderSessionId: sessionId },
    });

    if (!paymentIntent.client_secret) {
      return json(
        { error: "Unable to initialize secure online payment." },
        502,
      );
    }

    return json({ clientSecret: paymentIntent.client_secret }, 200);
  } catch (error) {
    if (error instanceof PaymentIntentBodyTooLargeError) {
      return json({ error: "The request is too large." }, 413);
    }
    if (
      error instanceof SyntaxError ||
      error instanceof InvalidCheckoutRequestError
    ) {
      return json(
        {
          error:
            error instanceof InvalidCheckoutRequestError
              ? error.message
              : "Invalid JSON request payload.",
        },
        400,
      );
    }
    return json(
      { error: "Unable to initialize secure online payment." },
      502,
    );
  }
}
