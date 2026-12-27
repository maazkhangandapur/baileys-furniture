import "server-only";

type RateWindow = { count: number; resetAt: number };
const rateWindows = new Map<string, RateWindow>();

function clientKey(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "anonymous"
  );
}

// This is deliberately a best-effort, per-process abuse guard. A distributed
// production rate limiter belongs at the edge and is not implied by this map.
export function consumeProcessRateLimit(
  request: Request,
  namespace: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  if (rateWindows.size > 2_000) {
    for (const [key, window] of rateWindows) {
      if (window.resetAt <= now) rateWindows.delete(key);
    }
  }
  const key = `${namespace}:${clientKey(request)}`;
  const current = rateWindows.get(key);
  if (!current || current.resetAt <= now) {
    rateWindows.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  current.count += 1;
  return current.count > limit;
}
