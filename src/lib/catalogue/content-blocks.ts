import type {
  ProductContentBlock,
  ProductContentBlockPlacement,
  ProductContentBlockStyle,
} from "../../types/database";

export type {
  ProductContentBlock,
  ProductContentBlockPlacement,
  ProductContentBlockStyle,
};

export const MAX_PRODUCT_CONTENT_BLOCKS = 12;
export const MAX_CONTENT_BLOCK_ITEMS = 40;

export const PRODUCT_CONTENT_BLOCK_PRESETS = [
  {
    key: "key-features",
    buttonLabel: "+ Key Features",
    title: "Key Features",
    style: "bullets" as const,
    placement: "main" as const,
    placeholder:
      "Handcrafted solid hardwood frame\nDeep button-tufted headboard",
  },
  {
    key: "specifications",
    buttonLabel: "+ Specifications",
    title: "Confirmed Specifications",
    style: "specs" as const,
    placement: "aside" as const,
    placeholder: "Origin: Made in the UK\nSafety: BS7177 Compliant",
  },
  {
    key: "dimensions",
    buttonLabel: "+ Dimensions & Sizing",
    title: "Dimensions",
    style: "prose" as const,
    placement: "aside" as const,
    placeholder:
      "Double: W 145cm × L 205cm × H 122cm\nKing Size: W 160cm × L 215cm × H 122cm",
  },
  {
    key: "care-delivery",
    buttonLabel: "+ Care & Delivery",
    title: "Care & Delivery Information",
    style: "bullets" as const,
    placement: "main" as const,
    placeholder:
      "1:00 PM – 11:00 PM scheduled UK delivery\nSpot clean velvet upholstery gently with a soft damp cloth",
  },
  {
    key: "blank",
    buttonLabel: "+ Blank Section",
    title: "Custom Section",
    style: "bullets" as const,
    placement: "main" as const,
    placeholder: "Enter one detail or bullet point per line",
  },
] as const;

export function splitLegacyPipeSummary(value: string | null | undefined): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  return value
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeStyle(style: unknown): ProductContentBlockStyle {
  if (style === "specs" || style === "prose" || style === "bullets") {
    return style;
  }
  return "bullets";
}

function normalizePlacement(placement: unknown): ProductContentBlockPlacement {
  if (placement === "aside" || placement === "main") {
    return placement;
  }
  return "main";
}

function sanitizeStoredBlock(
  raw: unknown,
  index: number,
): ProductContentBlock | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === "string" ? obj.title.trim() : "";
  if (!title) return null;

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items = rawItems
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
  if (items.length === 0) return null;

  const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
  return {
    id: rawId || `section-${index + 1}`,
    title,
    style: normalizeStyle(obj.style),
    placement: normalizePlacement(obj.placement),
    items,
  };
}

/**
 * Resolves custom storefront content sections for a product cleanly:
 * - When `product.content_blocks` is non-null (including explicit `[]`),
 *   returns those custom sections in stored order.
 * - When `product.content_blocks` is `null`/`undefined` (all 199 legacy rows
 *   and untouched products), synthesizes blocks on the fly from
 *   `key_features`, `confirmed_specs`, and `dimensions`.
 */
export function resolveProductContentBlocks(product: {
  key_features: string;
  confirmed_specs: string;
  dimensions?: string | null;
  content_blocks?: readonly ProductContentBlock[] | null;
}): ProductContentBlock[] {
  if (Array.isArray(product.content_blocks)) {
    return product.content_blocks
      .map((block, index) => sanitizeStoredBlock(block, index))
      .filter((block): block is ProductContentBlock => block !== null);
  }

  const blocks: ProductContentBlock[] = [];

  const features = splitLegacyPipeSummary(product.key_features);
  if (features.length > 0) {
    blocks.push({
      id: "legacy-key-features",
      title: "Key Features",
      style: "bullets",
      placement: "main",
      items: features,
    });
  }

  const specs = splitLegacyPipeSummary(product.confirmed_specs);
  if (specs.length > 0) {
    blocks.push({
      id: "legacy-confirmed-specs",
      title: "Confirmed Specifications",
      style: "specs",
      placement: "aside",
      items: specs,
    });
  }

  const dimensionsLines =
    typeof product.dimensions === "string" && product.dimensions.trim()
      ? product.dimensions
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
      : [];
  if (dimensionsLines.length > 0) {
    blocks.push({
      id: "legacy-dimensions",
      title: "Dimensions",
      style: "prose",
      placement: "aside",
      items: dimensionsLines,
    });
  }

  return blocks;
}

/**
 * Syncs matching standard-titled custom sections ("Key Features",
 * "Confirmed Specifications", "Dimensions") back into legacy text columns so
 * older tools and summaries stay up to date when sections are edited.
 */
export function syncLegacyColumnsFromContentBlocks(
  blocks: readonly ProductContentBlock[],
): {
  key_features: string;
  confirmed_specs: string;
  dimensions: string | null;
} {
  let keyFeaturesBlock: ProductContentBlock | undefined;
  let confirmedSpecsBlock: ProductContentBlock | undefined;
  let dimensionsBlock: ProductContentBlock | undefined;

  for (const block of blocks) {
    const normalizedTitle = block.title.trim().toLowerCase();
    if (!keyFeaturesBlock && normalizedTitle === "key features") {
      keyFeaturesBlock = block;
    } else if (
      !confirmedSpecsBlock &&
      normalizedTitle === "confirmed specifications"
    ) {
      confirmedSpecsBlock = block;
    } else if (!dimensionsBlock && normalizedTitle === "dimensions") {
      dimensionsBlock = block;
    }
  }

  const key_features = keyFeaturesBlock
    ? keyFeaturesBlock.items
        .map((item) => item.replace(/\|/g, " ").trim())
        .filter(Boolean)
        .join(" | ")
        .slice(0, 5000)
    : "";

  const confirmed_specs = confirmedSpecsBlock
    ? confirmedSpecsBlock.items
        .map((item) => item.replace(/\|/g, " ").trim())
        .filter(Boolean)
        .join(" | ")
        .slice(0, 5000)
    : "";

  const dimensionsJoined = dimensionsBlock
    ? dimensionsBlock.items
        .map((item) => item.trim())
        .filter(Boolean)
        .join("\n")
        .slice(0, 2000)
    : "";

  return {
    key_features,
    confirmed_specs,
    dimensions: dimensionsJoined || null,
  };
}
