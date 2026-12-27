export type OrderSessionHttpDependencies = Readonly<{
  placementEnabled: boolean;
  consumeRateLimit?: (request: Request) => boolean;
  verifyExistingSession?: (
    request: Request,
  ) => string | null | Promise<string | null>;
  getExpectedOrigin: () => string;
  issueSession: (request: Request) => Readonly<{ cookie: string }>;
}>;

const securityHeaders = {
  "Cache-Control": "no-store, max-age=0",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
};

function failure(
  code: string,
  message: string,
  status: number,
  extraHeaders?: HeadersInit,
): Response {
  return Response.json(
    { ok: false, error: { code, message } },
    { status, headers: { ...securityHeaders, ...extraHeaders } },
  );
}

async function hasRequestBodyBytes(request: Request): Promise<boolean> {
  const contentLength = request.headers.get("content-length")?.trim();
  if (contentLength !== undefined && !/^0+$/.test(contentLength)) return true;
  if (request.body === null) return false;

  const reader = request.body.getReader();
  try {
    const firstChunk = await reader.read();
    return !firstChunk.done;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function handleOrderSessionPost(
  request: Request,
  dependencies: OrderSessionHttpDependencies,
): Promise<Response> {
  if (!dependencies.placementEnabled) {
    return failure(
      "ORDER_PLACEMENT_DISABLED",
      "Online order placement is not available.",
      404,
    );
  }

  if (dependencies.consumeRateLimit?.(request)) {
    return failure(
      "RATE_LIMITED",
      "Too many verification session requests. Please wait a moment and try again.",
      429,
      { "Retry-After": "60" },
    );
  }

  try {
    if (request.headers.get("origin") !== dependencies.getExpectedOrigin()) {
      return failure("INVALID_ORIGIN", "The request origin is not allowed.", 403);
    }
    if (await hasRequestBodyBytes(request)) {
      return failure("INVALID_REQUEST", "This request must not have a body.", 400);
    }

    const existingSessionId =
      await dependencies.verifyExistingSession?.(request);
    if (existingSessionId) {
      return Response.json(
        { ok: true, reused: true },
        {
          status: 200,
          headers: securityHeaders,
        },
      );
    }

    const session = dependencies.issueSession(request);
    return Response.json(
      { ok: true },
      {
        status: 201,
        headers: {
          ...securityHeaders,
          "Set-Cookie": session.cookie,
        },
      },
    );
  } catch {
    return failure(
      "ORDER_PROTECTION_UNAVAILABLE",
      "Secure order-session setup is temporarily unavailable.",
      503,
    );
  }
}
