import type {
  ProductAvailability,
  ProductContentBlock,
  ProductContentBlockPlacement,
  ProductContentBlockStyle,
  ProductRow,
  RobotsDirective,
} from "@/types/database";
import {
  MAX_CONTENT_BLOCK_ITEMS,
  MAX_PRODUCT_CONTENT_BLOCKS,
  syncLegacyColumnsFromContentBlocks,
} from "../catalogue/content-blocks.ts";
import { normalizeSafeInternalPath } from "../seo/internal-links.ts";
import type {
  AdminProductImageRow,
  AdminProductOptionValueChoice,
} from "./product-media-contract";

export type UpdateProductDetailsInput = {
  name: string;
  h1: string;
  slug: string;
  subcategory_collection: string;
  short_description: string;
  full_description: string;
  key_features: string;
  confirmed_specs: string;
  dimensions: string | null;
  content_blocks?: ProductContentBlock[] | null;
  seo_title: string;
  meta_description: string;
  primary_keyword: string;
  secondary_keywords: string;
  og_title: string | null;
  og_description: string | null;
  robots_directive: RobotsDirective;
  internal_link_targets: string;
  faq_prompts: string;
  technical_notes: string | null;
  availability: ProductAvailability;
  cod_eligible: boolean;
};

export type ProductEditorInput = UpdateProductDetailsInput;

export type ProductFaqEntry = {
  question: string;
  answer: string;
};

export type AdminProductEditorData = {
  product: ProductRow;
  images: AdminProductImageRow[];
  optionValues: AdminProductOptionValueChoice[];
};

const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Converts a pipe-delimited string ("A | B | C") into a clean one-per-line
 * textarea value for human and browser-AI editing.
 */
export function pipeStringToMultiline(
  value: string | null | undefined,
): string {
  if (!value) return "";
  return value
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean)
    .join("\n");
}

/**
 * Normalizes multi-line or pipe-separated list input into a canonical
 * `" | "` delimited string stored in public.products.
 */
export function multilineToPipeString(
  value: string | null | undefined,
): string {
  if (!value) return "";
  return value
    .split(/[\r\n|]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" | ");
}

/**
 * Validates and normalizes line- or pipe-delimited internal link paths
 * into a deduplicated `" | "` delimited string.
 */
export function normalizeInternalLinkTargetsInput(
  value: string | null | undefined,
): string {
  if (!value || !value.trim()) return "";
  const seen = new Set<string>();
  const normalizedPaths: string[] = [];

  for (const rawEntry of value.split(/[\r\n|]+/)) {
    const entry = rawEntry.trim();
    if (!entry) continue;
    const safePath = normalizeSafeInternalPath(entry);
    if (!safePath) {
      throw new Error(
        `Invalid internal link target "${entry}": must be a safe internal path starting with '/'.`,
      );
    }
    if (!seen.has(safePath)) {
      seen.add(safePath);
      normalizedPaths.push(safePath);
    }
  }

  return normalizedPaths.join(" | ");
}

/**
 * Parses pipe- or newline-delimited FAQ entries in `Question? :: Answer` format
 * while remaining backwards-compatible with legacy question-only lines.
 */
export function parseProductFaqEntries(
  faqPrompts: string | null | undefined,
): ProductFaqEntry[] {
  if (typeof faqPrompts !== "string" || !faqPrompts.trim()) return [];

  const entries: ProductFaqEntry[] = [];
  for (const rawEntry of faqPrompts.split(/[\r\n|]+/)) {
    const entry = rawEntry.trim();
    if (!entry) continue;

    const sepIndex = entry.indexOf("::");
    if (sepIndex === -1) {
      entries.push({ question: entry, answer: "" });
      continue;
    }

    const question = entry.slice(0, sepIndex).trim();
    const answer = entry.slice(sepIndex + 2).trim();
    if (!question) continue;

    entries.push({ question, answer });
  }

  return entries;
}

export function filterCompleteProductFaqs(
  entries: readonly ProductFaqEntry[],
): ProductFaqEntry[] {
  return entries.filter(
    (entry) => entry.question.trim().length > 0 && entry.answer.trim().length > 0,
  );
}

/**
 * Serializes structured FAQ `{ question, answer }` rows back into the
 * pipe-delimited `Question? :: Answer | Legacy Question?` format stored in
 * `public.products.faq_prompts`.
 */
export function serializeProductFaqEntries(
  entries: ReadonlyArray<{ question: string; answer: string }>,
): string {
  const serialized: string[] = [];

  for (const entry of entries) {
    const question = entry.question.replace(/[\r\n|]+/g, " ").trim();
    if (!question) continue;

    const answer = entry.answer.replace(/[\r\n|]+/g, " ").trim();
    serialized.push(answer ? `${question} :: ${answer}` : question);
  }

  return serialized.join(" | ");
}

function readRequiredString(
  raw: Record<string, unknown>,
  field: string,
  label: string,
  maxLength: number,
): string {
  const val = typeof raw[field] === "string" ? raw[field].trim() : "";
  if (!val) {
    throw new Error(`Invalid ${label}: ${label} is required.`);
  }
  if (val.length > maxLength) {
    throw new Error(
      `Invalid ${label}: ${label} must be ${maxLength} characters or fewer.`,
    );
  }
  return val;
}

function readOptionalNonNullString(
  raw: Record<string, unknown>,
  field: string,
  label: string,
  maxLength: number,
): string {
  const val = typeof raw[field] === "string" ? raw[field].trim() : "";
  if (val.length > maxLength) {
    throw new Error(
      `Invalid ${label}: ${label} must be ${maxLength} characters or fewer.`,
    );
  }
  return val;
}

function readNullableString(
  raw: Record<string, unknown>,
  field: string,
  label: string,
  maxLength: number,
): string | null {
  if (raw[field] === null || raw[field] === undefined) return null;
  if (typeof raw[field] !== "string") {
    throw new Error(`Invalid ${label}.`);
  }
  const trimmed = raw[field].trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw new Error(
      `Invalid ${label}: ${label} must be ${maxLength} characters or fewer.`,
    );
  }
  return trimmed;
}

const VALID_BLOCK_STYLES = new Set<ProductContentBlockStyle>([
  "bullets",
  "specs",
  "prose",
]);
const VALID_BLOCK_PLACEMENTS = new Set<ProductContentBlockPlacement>([
  "main",
  "aside",
]);

export function validateContentBlocksInput(
  rawValue: unknown,
): ProductContentBlock[] | null | undefined {
  if (rawValue === undefined) return undefined;
  if (rawValue === null) return null;

  if (!Array.isArray(rawValue)) {
    throw new Error("Invalid custom sections: expected an array.");
  }
  if (rawValue.length > MAX_PRODUCT_CONTENT_BLOCKS) {
    throw new Error(
      `Invalid custom sections: maximum ${MAX_PRODUCT_CONTENT_BLOCKS} sections are allowed.`,
    );
  }

  return rawValue.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Invalid custom section at position ${index + 1}.`);
    }

    const row = entry as Record<string, unknown>;
    const title = typeof row.title === "string" ? row.title.trim() : "";
    if (!title || title.length > 120) {
      throw new Error(
        "Invalid section title: each section requires a title of 120 characters or fewer.",
      );
    }

    const style = row.style as ProductContentBlockStyle;
    if (!VALID_BLOCK_STYLES.has(style)) {
      throw new Error(`Invalid section layout style for "${title}".`);
    }

    const placement = row.placement as ProductContentBlockPlacement;
    if (!VALID_BLOCK_PLACEMENTS.has(placement)) {
      throw new Error(`Invalid section placement for "${title}".`);
    }

    if (!Array.isArray(row.items)) {
      throw new Error(`Invalid section lines for "${title}".`);
    }

    const items: string[] = [];
    for (const rawItem of row.items) {
      if (typeof rawItem !== "string") {
        throw new Error(`Invalid section line in "${title}".`);
      }
      const trimmed = rawItem.trim();
      if (!trimmed) continue;
      if (trimmed.length > 500) {
        throw new Error(
          `Invalid section "${title}": each line must be 500 characters or fewer.`,
        );
      }
      items.push(trimmed);
    }

    if (items.length === 0) {
      throw new Error(
        `Invalid section "${title}": add at least one line or remove the empty section.`,
      );
    }
    if (items.length > MAX_CONTENT_BLOCK_ITEMS) {
      throw new Error(
        `Invalid section "${title}": maximum ${MAX_CONTENT_BLOCK_ITEMS} lines per section.`,
      );
    }

    const rawId = typeof row.id === "string" ? row.id.trim() : "";
    const safeId = rawId
      ? rawId.slice(0, 80)
      : `section-${index + 1}`;

    return {
      id: safeId,
      title,
      style,
      placement,
      items,
    };
  });
}

export function validateProductDetailsInput(
  input: unknown,
): UpdateProductDetailsInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid product details payload.");
  }

  const raw = input as Record<string, unknown>;

  const name = readRequiredString(raw, "name", "product name", 200);
  const h1 = readRequiredString(raw, "h1", "H1 heading", 240);
  const slug = readRequiredString(raw, "slug", "slug", 160).toLowerCase();
  if (!SLUG_REGEX.test(slug)) {
    throw new Error(
      "Invalid slug: use lowercase letters, numbers, and single hyphens only (e.g. windsor-ottoman-bed).",
    );
  }

  const subcategory_collection = readRequiredString(
    raw,
    "subcategory_collection",
    "subcategory collection",
    160,
  );

  const short_description = readOptionalNonNullString(
    raw,
    "short_description",
    "short description",
    1000,
  );
  const full_description = readOptionalNonNullString(
    raw,
    "full_description",
    "full description",
    20000,
  );

  const rawKeyFeatures = readOptionalNonNullString(
    raw,
    "key_features",
    "key features",
    5000,
  );
  const rawConfirmedSpecs = readOptionalNonNullString(
    raw,
    "confirmed_specs",
    "confirmed specifications",
    5000,
  );
  const rawInternalLinkTargets = readOptionalNonNullString(
    raw,
    "internal_link_targets",
    "internal link targets",
    5000,
  );
  const rawFaqPrompts = readOptionalNonNullString(
    raw,
    "faq_prompts",
    "FAQ prompts",
    10000,
  );

  const content_blocks = validateContentBlocksInput(raw.content_blocks);
  const syncedLegacy = Array.isArray(content_blocks)
    ? syncLegacyColumnsFromContentBlocks(content_blocks)
    : null;

  const key_features = syncedLegacy
    ? syncedLegacy.key_features
    : multilineToPipeString(rawKeyFeatures);
  const confirmed_specs = syncedLegacy
    ? syncedLegacy.confirmed_specs
    : multilineToPipeString(rawConfirmedSpecs);
  const internal_link_targets = normalizeInternalLinkTargetsInput(
    rawInternalLinkTargets,
  );
  const faq_prompts = multilineToPipeString(rawFaqPrompts);

  const dimensions = syncedLegacy
    ? syncedLegacy.dimensions
    : readNullableString(raw, "dimensions", "dimensions", 2000);
  const seo_title = readRequiredString(raw, "seo_title", "SEO title", 300);
  const meta_description = readOptionalNonNullString(
    raw,
    "meta_description",
    "meta description",
    500,
  );
  const primary_keyword = readOptionalNonNullString(
    raw,
    "primary_keyword",
    "primary keyword",
    200,
  );
  const secondary_keywords = multilineToPipeString(
    readOptionalNonNullString(
      raw,
      "secondary_keywords",
      "secondary keywords",
      1000,
    ),
  );

  const og_title = readNullableString(raw, "og_title", "OpenGraph title", 300);
  const og_description = readNullableString(
    raw,
    "og_description",
    "OpenGraph description",
    500,
  );

  const robotsRaw =
    typeof raw.robots_directive === "string"
      ? raw.robots_directive.trim()
      : "";
  if (robotsRaw !== "index,follow" && robotsRaw !== "noindex,follow") {
    throw new Error(
      "Invalid robots directive: must be 'index,follow' or 'noindex,follow'.",
    );
  }

  const technical_notes = readNullableString(
    raw,
    "technical_notes",
    "technical notes",
    5000,
  );

  const availability =
    typeof raw.availability === "string" ? raw.availability.trim() : "";
  if (availability !== "available" && availability !== "out_of_stock") {
    throw new Error(
      "Availability must be either 'available' or 'out_of_stock'.",
    );
  }

  const cod_eligible =
    raw.cod_eligible === undefined ? false : raw.cod_eligible;
  if (typeof cod_eligible !== "boolean") {
    throw new Error("COD eligibility must be a boolean.");
  }

  return {
    name,
    h1,
    slug,
    subcategory_collection,
    short_description,
    full_description,
    key_features,
    confirmed_specs,
    dimensions,
    ...(content_blocks !== undefined ? { content_blocks } : {}),
    seo_title,
    meta_description,
    primary_keyword,
    secondary_keywords,
    og_title,
    og_description,
    robots_directive: robotsRaw,
    internal_link_targets,
    faq_prompts,
    technical_notes,
    availability,
    cod_eligible,
  };
}
