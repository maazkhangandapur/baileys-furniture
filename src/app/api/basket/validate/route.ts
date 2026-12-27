import { validateServerBasket } from "@/lib/basket/server";
import {
  InvalidBasketRequestError,
  isBasketRequestBodyTooLarge,
  parseBasketValidationRequest,
} from "@/lib/basket/validation-contract";
import { consumeProcessRateLimit } from "@/lib/server/request-throttle";

const RATE_LIMIT = 30;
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
      "basket-validation",
      RATE_LIMIT,
      RATE_WINDOW_MS,
    )
  ) {
    return json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many basket requests. Please wait a moment and try again.",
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
  if (isBasketRequestBodyTooLarge(declaredLength)) {
    return json(
      {
        ok: false,
        error: { code: "INVALID_REQUEST", message: "The request is too large." },
      },
      413,
    );
  }
  try {
    const rawBody = await request.text();
    if (isBasketRequestBodyTooLarge(rawBody)) {
      return json(
        {
          ok: false,
          error: { code: "INVALID_REQUEST", message: "The request is too large." },
        },
        413,
      );
    }
    const validationRequest = parseBasketValidationRequest(JSON.parse(rawBody));
    const basket = await validateServerBasket(validationRequest);
    return json({ ok: true, basket });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof InvalidBasketRequestError) {
      return json(
        {
          ok: false,
          error: {
            code: "INVALID_REQUEST",
            message:
              error instanceof InvalidBasketRequestError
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
          code: "BASKET_VALIDATION_UNAVAILABLE",
          message: "The basket could not be validated at the moment.",
        },
      },
      500,
    );
  }
}
