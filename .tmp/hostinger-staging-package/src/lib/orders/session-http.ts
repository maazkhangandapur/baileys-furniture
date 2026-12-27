export type OrderSessionHttpDependencies = Readonly<{
  placementEnabled: boolean;
  getExpectedOrigin: () => string;
  issueSession: () => Readonly<{ cookie: string }>;
}>;

const securityHeaders = {
  "Cache-Control": "no-store, max-age=0",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
};

function failure(code: string, message: string, status: number): Response {
  return Response.json(
    { ok: false, error: { code, message } },
    { status, headers: securityHeaders },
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

  try {
    if (request.headers.get("origin") !== dependencies.getExpectedOrigin()) {
      return failure("INVALID_ORIGIN", "The request origin is not allowed.", 403);
    }
    if (await hasRequestBodyBytes(request)) {
      return failure("INVALID_REQUEST", "This request must not have a body.", 400);
    }

    const session = dependencies.issueSession();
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
