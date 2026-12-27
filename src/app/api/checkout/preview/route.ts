import {
  InvalidCheckoutRequestError,
  isCheckoutRequestBodyTooLarge,
  parseCheckoutPreviewRequest,
} from "@/lib/checkout/contract";
import { previewServerCheckout } from "@/lib/checkout/server";
import { consumeProcessRateLimit } from "@/lib/server/request-throttle";

const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;

function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

export async function POST(request: Request): Promise<Response> {
  if (
    consumeProcessRateLimit(
      request,
      "checkout-preview",
      RATE_LIMIT,
      RATE_WINDOW_MS,
    )
  ) {
    return json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many checkout requests. Please wait a moment and try again.",
        },
      },
      429,
      { "Retry-After": "60" },
    );
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json(
      { ok: false, error: { code: "INVALID_REQUEST", message: "JSON is required." } },
      415,
    );
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (isCheckoutRequestBodyTooLarge(declaredLength)) {
    return json(
      { ok: false, error: { code: "INVALID_REQUEST", message: "The request is too large." } },
      413,
    );
  }
  try {
    const rawBody = await request.text();
    if (isCheckoutRequestBodyTooLarge(rawBody)) {
      return json(
        { ok: false, error: { code: "INVALID_REQUEST", message: "The request is too large." } },
        413,
      );
    }
    const previewRequest = parseCheckoutPreviewRequest(JSON.parse(rawBody));
    const preview = await previewServerCheckout(previewRequest);
    return json({ ok: true, preview });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof InvalidCheckoutRequestError) {
      return json(
        {
          ok: false,
          error: {
            code: "INVALID_REQUEST",
            message:
              error instanceof InvalidCheckoutRequestError
                ? error.message
                : "The request body is not valid JSON.",
          },
        },
        400,
      );
    }
    return json(
      {
        ok: false,
        error: {
          code: "CHECKOUT_PREVIEW_UNAVAILABLE",
          message: "Checkout validation is temporarily unavailable.",
        },
      },
      500,
    );
  }
}
