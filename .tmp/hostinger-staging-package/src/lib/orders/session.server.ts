import "server-only";

import { getOrderSessionConfig } from "./config.server";
import {
  issueOrderSessionToken,
  orderSessionCookie,
  orderSessionCookieValue,
  verifyOrderSessionToken,
} from "./session-token";

export function issueOrderSession(): Readonly<{
  cookie: string;
  expiresAt: number;
}> {
  const { signingSecret, ttlSeconds } = getOrderSessionConfig();
  const issued = issueOrderSessionToken(signingSecret, ttlSeconds);
  return {
    cookie: orderSessionCookie(issued.token, ttlSeconds),
    expiresAt: issued.expiresAt,
  };
}

export function verifyOrderSession(request: Request): string | null {
  const token = orderSessionCookieValue(request);
  if (!token) return null;
  const { signingSecret } = getOrderSessionConfig();
  return verifyOrderSessionToken(token, signingSecret)?.sessionId ?? null;
}
