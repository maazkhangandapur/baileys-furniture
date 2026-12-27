const SENTINEL_ORIGIN = "https://example.invalid";

/**
 * Validates an internal redirect target to block open redirects and normalizes
 * trailing slashes ONLY on the pathname segment so query strings and hashes
 * (e.g., `/search/?q=bed#results`) are never corrupted.
 */
export function normalizeSafeRedirectPath(
  nextParam: string | null | undefined,
  fallback = "/account/",
): string {
  if (typeof nextParam !== "string") return fallback;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, SENTINEL_ORIGIN);
  } catch {
    return fallback;
  }

  // Reject protocol-relative / backslash tricks (e.g. "/\\evil.com")
  if (parsed.origin !== SENTINEL_ORIGIN) {
    return fallback;
  }

  const normalizedPathname = parsed.pathname.endsWith("/")
    ? parsed.pathname
    : `${parsed.pathname}/`;

  return `${normalizedPathname}${parsed.search}${parsed.hash}`;
}
