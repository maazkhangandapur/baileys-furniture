import "server-only";

let cachedSiteUrl: URL | undefined;

export function getSiteUrl(): URL {
  if (cachedSiteUrl) return cachedSiteUrl;

  const value = process.env.SITE_URL?.trim();
  if (!value) {
    throw new Error("Missing required environment variable: SITE_URL");
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("SITE_URL must be a valid absolute URL");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("SITE_URL must use HTTPS");
  }

  if (
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error("SITE_URL must contain only an HTTPS origin");
  }

  cachedSiteUrl = new URL(parsed.origin);
  return cachedSiteUrl;
}

export function absoluteSiteUrl(pathname: string): string {
  if (!pathname.startsWith("/")) {
    throw new Error("Canonical paths must start with a slash");
  }

  return new URL(pathname, getSiteUrl()).toString();
}

export function resolveSiteUrl(): string {
  try {
    return getSiteUrl().origin;
  } catch {
    return (process.env.SITE_URL?.trim() || "https://baileysfurniture.co.uk").replace(/\/+$/, "");
  }
}

