import { createHash, timingSafeEqual } from "node:crypto";

import type { NextRequest } from "next/server.js";
import { NextResponse } from "next/server.js";

const AUTHENTICATION_REALM = "Baileys Furniture Staging";
const MAX_AUTHORIZATION_HEADER_LENGTH = 4096;
const MINIMUM_PASSWORD_LENGTH = 24;

type StagingCredentials = Readonly<{
  username: string;
  password: string;
}>;

function setting(name: string): string | undefined {
  return process.env[name]?.trim().toLowerCase();
}

function stagingCredentials(): StagingCredentials | undefined {
  const username = process.env.STAGING_BASIC_AUTH_USERNAME;
  const password = process.env.STAGING_BASIC_AUTH_PASSWORD;

  if (
    !username ||
    username !== username.trim() ||
    username.length > 128 ||
    username.includes(":") ||
    /[\u0000-\u001f\u007f]/u.test(username) ||
    !password ||
    password.length < MINIMUM_PASSWORD_LENGTH ||
    password.length > 1024 ||
    /[\u0000\r\n]/u.test(password)
  ) {
    return undefined;
  }

  return { username, password };
}

function decodeBasicCredentials(
  authorization: string | null,
): StagingCredentials | undefined {
  if (
    !authorization ||
    authorization.length > MAX_AUTHORIZATION_HEADER_LENGTH
  ) {
    return undefined;
  }

  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/iu.exec(authorization);
  const token = match?.[1];
  if (!token || token.length % 4 !== 0) return undefined;

  const decoded = Buffer.from(token, "base64");
  if (decoded.toString("base64") !== token) return undefined;

  const separator = decoded.indexOf(0x3a);
  if (separator <= 0) return undefined;

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    return {
      username: decoder.decode(decoded.subarray(0, separator)),
      password: decoder.decode(decoded.subarray(separator + 1)),
    };
  } catch {
    return undefined;
  }
}

function constantTimeEqual(candidate: string, expected: string): boolean {
  const candidateDigest = createHash("sha256").update(candidate, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(candidateDigest, expectedDigest);
}

function securityHeaders(): HeadersInit {
  return {
    "Cache-Control": "private, no-store, max-age=0",
    "Referrer-Policy": "no-referrer",
    "Strict-Transport-Security": "max-age=31536000",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
  };
}

function configurationUnavailable(): Response {
  return new Response("Staging access is unavailable.", {
    status: 503,
    headers: securityHeaders(),
  });
}

function authenticationRequired(): Response {
  const headers = new Headers(securityHeaders());
  headers.set(
    "WWW-Authenticate",
    `Basic realm="${AUTHENTICATION_REALM}", charset="UTF-8"`,
  );
  return new Response("Authentication required.", { status: 401, headers });
}

export function proxy(request: NextRequest): Response {
  const stagingDeployment = setting("STAGING_DEPLOYMENT");
  const accessProtection = setting("STAGING_BASIC_AUTH_ENABLED");
  const productionDefaults =
    (stagingDeployment === undefined || stagingDeployment === "false") &&
    (accessProtection === undefined || accessProtection === "false");
  if (productionDefaults) {
    return NextResponse.next();
  }
  if (stagingDeployment !== "true" || accessProtection !== "true") {
    return configurationUnavailable();
  }

  const expected = stagingCredentials();
  if (!expected) return configurationUnavailable();

  const supplied = decodeBasicCredentials(request.headers.get("authorization"));
  if (!supplied) return authenticationRequired();
  const usernameMatches = constantTimeEqual(supplied.username, expected.username);
  const passwordMatches = constantTimeEqual(supplied.password, expected.password);
  if (!usernameMatches || !passwordMatches) return authenticationRequired();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("authorization");
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  for (const [name, value] of Object.entries(securityHeaders())) {
    response.headers.set(name, value);
  }
  return response;
}
