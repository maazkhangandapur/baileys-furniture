import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export const ORDER_SESSION_COOKIE_NAME = "__Host-bf-order-session";

type OrderSessionPayload = Readonly<{
  version: 1;
  sessionId: string;
  issuedAt: number;
  expiresAt: number;
}>;

type SessionTokenDependencies = Readonly<{
  now: () => number;
  randomSessionId: () => string;
}>;

const defaultDependencies: SessionTokenDependencies = {
  now: Date.now,
  randomSessionId: () => randomBytes(32).toString("base64url"),
};

function signature(encodedPayload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(encodedPayload, "utf8").digest();
}

export function issueOrderSessionToken(
  secret: string,
  ttlSeconds: number,
  dependencies: Partial<SessionTokenDependencies> = {},
): Readonly<{ token: string; sessionId: string; expiresAt: number }> {
  const runtime = { ...defaultDependencies, ...dependencies };
  const issuedAt = runtime.now();
  const sessionId = runtime.randomSessionId();
  const payload: OrderSessionPayload = {
    version: 1,
    sessionId,
    issuedAt,
    expiresAt: issuedAt + ttlSeconds * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const encodedSignature = signature(encodedPayload, secret).toString("base64url");
  return {
    token: `${encodedPayload}.${encodedSignature}`,
    sessionId,
    expiresAt: payload.expiresAt,
  };
}

export function verifyOrderSessionToken(
  token: string,
  secret: string,
  now: number = Date.now(),
): Readonly<{ sessionId: string; expiresAt: number }> | null {
  if (token.length > 2048 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) {
    return null;
  }
  const [encodedPayload, encodedSignature] = token.split(".");

  let suppliedSignature: Buffer;
  let payload: unknown;
  try {
    suppliedSignature = Buffer.from(encodedSignature, "base64url");
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as unknown;
  } catch {
    return null;
  }

  const expectedSignature = signature(encodedPayload, secret);
  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  ) {
    return null;
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload)
  ) {
    return null;
  }

  const candidate = payload as Record<string, unknown>;
  if (
    candidate.version !== 1 ||
    typeof candidate.sessionId !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(candidate.sessionId) ||
    typeof candidate.issuedAt !== "number" ||
    !Number.isSafeInteger(candidate.issuedAt) ||
    typeof candidate.expiresAt !== "number" ||
    !Number.isSafeInteger(candidate.expiresAt) ||
    candidate.expiresAt <= candidate.issuedAt ||
    candidate.issuedAt > now + 30_000 ||
    candidate.expiresAt <= now
  ) {
    return null;
  }
  return {
    sessionId: candidate.sessionId,
    expiresAt: candidate.expiresAt,
  };
}

export function orderSessionCookie(token: string, ttlSeconds: number): string {
  return [
    `${ORDER_SESSION_COOKIE_NAME}=${token}`,
    "Path=/",
    `Max-Age=${ttlSeconds}`,
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
  ].join("; ");
}

export function orderSessionCookieValue(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const item of header.split(";")) {
    const separator = item.indexOf("=");
    if (separator < 0) continue;
    const name = item.slice(0, separator).trim();
    if (name === ORDER_SESSION_COOKIE_NAME) {
      return item.slice(separator + 1).trim() || null;
    }
  }
  return null;
}
