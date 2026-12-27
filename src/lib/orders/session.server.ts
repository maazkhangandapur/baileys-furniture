import "server-only";

import { getOrderSessionConfig } from "./config.server";
import {
  issueOrderSessionToken,
  orderSessionCookie,
  orderSessionCookieValue,
  verifyOrderSessionToken,
} from "./session-token";

function isSecureSessionContext(request?: Request): boolean {
  if (!request) return true;

  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ?? "";
  if (forwardedProto === "https") return true;

  const origin = request.headers.get("origin")?.trim().toLowerCase() ?? "";
  if (origin.startsWith("https://")) return true;

  let requestUrlProtocol = "";
  let requestHostname = "";
  try {
    const parsed = new URL(request.url);
    requestUrlProtocol = parsed.protocol;
    requestHostname = parsed.hostname.toLowerCase();
  } catch {
    // Ignore malformed URL
  }

  if (requestUrlProtocol === "https:") return true;

  const isPlainLocalHttp =
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:") ||
    origin === "http://localhost" ||
    origin === "http://127.0.0.1" ||
    (requestUrlProtocol === "http:" &&
      (requestHostname === "localhost" || requestHostname === "127.0.0.1"));

  if (isPlainLocalHttp) {
    return false;
  }

  return true;
}

export function issueOrderSession(request?: Request): Readonly<{
  cookie: string;
  expiresAt: number;
}> {
  const { signingSecret, ttlSeconds } = getOrderSessionConfig();
  const issued = issueOrderSessionToken(signingSecret, ttlSeconds);
  return {
    cookie: orderSessionCookie(issued.token, ttlSeconds, {
      secure: isSecureSessionContext(request),
    }),
    expiresAt: issued.expiresAt,
  };
}

export function verifyOrderSession(request: Request): string | null {
  const token = orderSessionCookieValue(request);
  if (!token) return null;
  const { signingSecret } = getOrderSessionConfig();
  return verifyOrderSessionToken(token, signingSecret)?.sessionId ?? null;
}
