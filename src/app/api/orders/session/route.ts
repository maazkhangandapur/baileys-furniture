import { isOrderPlacementEnabled } from "@/lib/orders/config.server";
import { handleOrderSessionPost } from "@/lib/orders/session-http";
import {
  issueOrderSession,
  verifyOrderSession,
} from "@/lib/orders/session.server";
import { consumeProcessRateLimit } from "@/lib/server/request-throttle";
import { getSiteUrl } from "@/lib/site-url";

const SESSION_RATE_LIMIT = 30;
const SESSION_RATE_WINDOW_MS = 60_000;

function resolveExpectedOrigin(request: Request): string {
  const origin = request.headers.get("origin");
  const isDev =
    process.env.NODE_ENV === "development" ||
    process.env.TURNSTILE_BYPASS_DEV === "true";
  if (
    isDev &&
    origin &&
    (origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:"))
  ) {
    return origin;
  }
  return getSiteUrl().origin;
}

export async function POST(request: Request): Promise<Response> {
  return handleOrderSessionPost(request, {
    placementEnabled: isOrderPlacementEnabled(),
    consumeRateLimit: (req) =>
      consumeProcessRateLimit(
        req,
        "orders-session",
        SESSION_RATE_LIMIT,
        SESSION_RATE_WINDOW_MS,
      ),
    verifyExistingSession: verifyOrderSession,
    getExpectedOrigin: () => resolveExpectedOrigin(request),
    issueSession: (req) => issueOrderSession(req),
  });
}
