import "server-only";

import { getSiteUrl } from "@/lib/site-url";
import { verifyOrderSession } from "./session.server";

export function isOrderDevBypassEnabled(): boolean {
  return (
    process.env.NODE_ENV === "development" ||
    process.env.TURNSTILE_BYPASS_DEV === "true"
  );
}

export function resolveOrderExpectedOrigin(
  request: Request,
  placementEnabled: boolean,
): string {
  if (!placementEnabled) return "";
  const origin = request.headers.get("origin");
  if (
    isOrderDevBypassEnabled() &&
    origin &&
    (origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:"))
  ) {
    return origin;
  }
  return getSiteUrl().origin;
}

export function resolveVerifiedOrderSessionId(request: Request): string | null {
  if (isOrderDevBypassEnabled()) {
    try {
      return verifyOrderSession(request) ?? "dev-bypass-session-id";
    } catch {
      return "dev-bypass-session-id";
    }
  }
  return verifyOrderSession(request);
}
