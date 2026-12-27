import { ProductPricingError } from "@/lib/pricing/engine";
import {
  InvalidQuoteRequestError,
  parseQuoteRequest,
} from "@/lib/pricing/quote-contract";
import { calculateServerProductPrice } from "@/lib/pricing/server";
import { consumeProcessRateLimit } from "@/lib/server/request-throttle";

const MAX_BODY_CHARACTERS = 16_384;
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;

function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  if (
    consumeProcessRateLimit(request, "product-quote", RATE_LIMIT, RATE_WINDOW_MS)
  ) {
    return json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many price requests. Please wait a moment and try again.",
        },
      },
      429,
      { "Retry-After": "60" },
    );
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return json(
      {
        ok: false,
        error: { code: "INVALID_REQUEST", message: "JSON is required." },
      },
      415,
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_CHARACTERS) {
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
    if (rawBody.length > MAX_BODY_CHARACTERS) {
      return json(
        {
          ok: false,
          error: { code: "INVALID_REQUEST", message: "The request is too large." },
        },
        413,
      );
    }
    const quoteRequest = parseQuoteRequest(JSON.parse(rawBody));
    const quote = await calculateServerProductPrice(quoteRequest);
    return json({ ok: true, quote });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof InvalidQuoteRequestError) {
      return json(
        {
          ok: false,
          error: {
            code: "INVALID_REQUEST",
            message:
              error instanceof InvalidQuoteRequestError
                ? error.message
                : "The request body is not valid JSON.",
          },
        },
        400,
      );
    }
    if (error instanceof ProductPricingError) {
      const status = error.code === "UNKNOWN_PRODUCT" ? 404 : 422;
      return json(
        {
          ok: false,
          error: { code: error.code, message: error.message },
        },
        status,
      );
    }
    return json(
      {
        ok: false,
        error: {
          code: "QUOTE_UNAVAILABLE",
          message: "An authoritative price is temporarily unavailable.",
        },
      },
      500,
    );
  }
}
