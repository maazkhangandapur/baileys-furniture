export type InternalTextToken =
  | { type: "text"; value: string }
  | { type: "link"; label: string; href: string };

const ORIGIN_PLACEHOLDER = "https://baileysfurniture.co.uk";
const CONTROL_OR_WHITESPACE_REGEX = /[\u0000-\u001F\u007F\s]/;
const UNSAFE_CHAR_REGEX = /[\\<>"'`]/;
const FILE_EXTENSION_REGEX = /\.[a-z0-9]{1,8}$/i;
const MARKDOWN_LINK_REGEX = /\[([^\]\r\n]+)\]\(([^)\r\n]+)\)/g;

/**
 * Validates and normalizes an internal relative URL path.
 * Rejects external schemes (`http:`, `https:`, `javascript:`, `mailto:`, etc.),
 * protocol-relative paths (`//`), backslashes, whitespace, and control chars.
 */
export function normalizeSafeInternalPath(rawPath: string): string | null {
  if (typeof rawPath !== "string") return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;

  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return null;
  }

  if (
    CONTROL_OR_WHITESPACE_REGEX.test(trimmed) ||
    UNSAFE_CHAR_REGEX.test(trimmed) ||
    trimmed.includes(":") ||
    trimmed.includes("..")
  ) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, ORIGIN_PLACEHOLDER);
    if (
      parsed.origin !== ORIGIN_PLACEHOLDER ||
      parsed.protocol !== "https:" ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return null;
    }

    const pathname =
      parsed.pathname !== "/" &&
      !parsed.pathname.endsWith("/") &&
      !FILE_EXTENSION_REGEX.test(parsed.pathname)
        ? `${parsed.pathname}/`
        : parsed.pathname;

    return `${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function isSafeInternalPath(rawPath: string): boolean {
  return normalizeSafeInternalPath(rawPath) !== null;
}

function appendPlainTextToken(
  tokens: InternalTextToken[],
  text: string,
): void {
  if (!text) return;
  const previous = tokens[tokens.length - 1];
  if (previous && previous.type === "text") {
    previous.value += text;
    return;
  }
  tokens.push({ type: "text", value: text });
}

/**
 * XSS-safe tokenizer converting Markdown-style internal links `[Anchor](/path/)`
 * into safe link tokens while keeping unsafe or malformed targets as plain text.
 */
export function parseSafeInternalLinks(text: string): InternalTextToken[] {
  if (typeof text !== "string" || !text) return [];

  const tokens: InternalTextToken[] = [];
  let lastIndex = 0;

  MARKDOWN_LINK_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = MARKDOWN_LINK_REGEX.exec(text)) !== null) {
    const matchIndex = match.index;
    if (matchIndex > lastIndex) {
      appendPlainTextToken(tokens, text.slice(lastIndex, matchIndex));
    }

    const rawAnchor = match[1] ?? "";
    const rawTarget = match[2] ?? "";
    const safeHref = normalizeSafeInternalPath(rawTarget);

    if (rawAnchor.trim().length > 0 && safeHref !== null) {
      tokens.push({
        type: "link",
        label: rawAnchor,
        href: safeHref,
      });
    } else {
      appendPlainTextToken(tokens, match[0]);
    }

    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < text.length) {
    appendPlainTextToken(tokens, text.slice(lastIndex));
  }

  return tokens;
}

/**
 * Strips safe `[Anchor](/path/)` markdown syntax to plain anchor text for
 * non-HTML targets such as Schema.org JSON-LD or OpenGraph text.
 */
export function stripInternalLinkMarkdown(text: string): string {
  if (typeof text !== "string" || !text) return "";
  return parseSafeInternalLinks(text)
    .map((token) => (token.type === "link" ? token.label : token.value))
    .join("");
}

/**
 * Extracts deduplicated, validated internal paths from pipe- or newline-delimited
 * `internal_link_targets` storage strings.
 */
export function parseInternalLinkTargets(
  rawTargets: string | null | undefined,
): string[] {
  if (typeof rawTargets !== "string" || !rawTargets.trim()) return [];
  const seen = new Set<string>();
  const resolved: string[] = [];

  for (const entry of rawTargets.split(/[\r\n|]+/)) {
    const safePath = normalizeSafeInternalPath(entry);
    if (!safePath || seen.has(safePath)) continue;
    seen.add(safePath);
    resolved.push(safePath);
  }

  return resolved;
}

/**
 * Converts a relative URL path such as `/beds/ottoman-beds/` into a readable
 * fallback title (`Ottoman Beds`) when a directory lookup match is absent.
 */
export function formatSlugTitleFromPath(path: string): string {
  const cleanPath = path.split(/[?#]/)[0] ?? "";
  const segments = cleanPath
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);
  const lastSegment = segments[segments.length - 1];
  if (!lastSegment) return "Explore Collection";

  return lastSegment
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
