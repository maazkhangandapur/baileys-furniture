import type { ProductRow } from "@/types/database";
import { stripInternalLinkMarkdown } from "./internal-links.ts";

export const DEFAULT_SITE_URL = "https://baileysfurniture.co.uk";

export function resolveSiteUrl(candidate?: string): string {
  const value = (
    candidate ??
    (typeof process !== "undefined" ? process.env?.SITE_URL : undefined)
  )?.trim();
  if (!value) {
    return DEFAULT_SITE_URL;
  }
  try {
    const url = new URL(value);
    return url.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

/**
 * Escapes '<' to '\u003c' in JSON stringification to prevent HTML parser
 * breakout (XSS) when embedding in `<script type="application/ld+json">`.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildOrganizationJsonLd(siteUrl: string) {
  const baseUrl = siteUrl.replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Baileys Furniture",
    url: baseUrl,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      email: "support@baileysfurniture.co.uk",
    },
  };
}

export function buildWebsiteJsonLd(siteUrl: string) {
  const baseUrl = siteUrl.replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Baileys Furniture",
    url: baseUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: `${baseUrl}/search/?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export type BreadcrumbItemInput = {
  name?: string;
  label?: string;
  path?: string;
  href?: string;
};

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }> | Array<BreadcrumbItemInput>,
  siteUrl: string,
) {
  const baseUrl = siteUrl.replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => {
      const name =
        ("name" in item && item.name) ||
        ("label" in item && item.label) ||
        "";
      const rawPath =
        ("path" in item && item.path) ||
        ("href" in item && item.href) ||
        "/";
      const itemUrl =
        rawPath.startsWith("http://") || rawPath.startsWith("https://")
          ? rawPath
          : `${baseUrl}${rawPath.startsWith("/") ? "" : "/"}${rawPath}`;

      return {
        "@type": "ListItem",
        position: index + 1,
        name,
        item: itemUrl,
      };
    }),
  };
}

export function mapProductAvailability(
  availability?: string | boolean | null,
): "https://schema.org/InStock" | "https://schema.org/OutOfStock" {
  if (
    availability === "out_of_stock" ||
    availability === "OutOfStock" ||
    availability === "outOfStock" ||
    availability === false
  ) {
    return "https://schema.org/OutOfStock";
  }
  return "https://schema.org/InStock";
}

export type ProductInputLike =
  | ProductRow
  | {
      product: ProductRow;
      images?: readonly { publicUrl: string }[];
      primaryImageUrl?: string | null;
    }
  | {
      name: string;
      description?: string | null;
      short_description?: string | null;
      full_description?: string | null;
      meta_description?: string | null;
      from_price_pence?: number | null;
      price_pence?: number | null;
      price?: number | null;
      availability?: string | boolean | null;
      canonical_path?: string | null;
      slug?: string | null;
      product_code?: string | null;
      sku?: string | null;
      images?: readonly ({ publicUrl?: string; public_url?: string } | string)[];
      primaryImageUrl?: string | null;
      [key: string]: unknown;
    };

function extractProductImageUrls(
  input: ProductInputLike,
): string[] {
  const outer = input as Record<string, unknown>;
  const rawImages = Array.isArray(outer.images)
    ? outer.images
    : "product" in outer &&
        outer.product &&
        typeof outer.product === "object" &&
        Array.isArray((outer.product as Record<string, unknown>).images)
      ? ((outer.product as Record<string, unknown>).images as unknown[])
      : [];

  const urls: string[] = [];
  for (const entry of rawImages) {
    if (typeof entry === "string" && entry.trim()) {
      urls.push(entry.trim());
    } else if (entry && typeof entry === "object") {
      const obj = entry as Record<string, unknown>;
      const candidate =
        (typeof obj.publicUrl === "string" && obj.publicUrl.trim()) ||
        (typeof obj.public_url === "string" && obj.public_url.trim()) ||
        null;
      if (candidate) {
        urls.push(candidate);
      }
    }
  }

  if (urls.length === 0 && typeof outer.primaryImageUrl === "string" && outer.primaryImageUrl.trim()) {
    urls.push(outer.primaryImageUrl.trim());
  }

  return urls;
}

export function buildProductJsonLd(
  product: ProductInputLike,
  siteUrl: string,
) {
  const p = (
    "product" in product && (product as { product: ProductRow }).product
      ? (product as { product: ProductRow }).product
      : product
  ) as Record<string, unknown>;

  const baseUrl = siteUrl.replace(/\/+$/, "");
  const canonicalPath =
    (typeof p.canonical_path === "string" && p.canonical_path) ||
    (typeof p.slug === "string" && p.slug ? `/products/${p.slug}/` : "/");
  const productUrl =
    canonicalPath.startsWith("http://") || canonicalPath.startsWith("https://")
      ? canonicalPath
      : `${baseUrl}${canonicalPath.startsWith("/") ? "" : "/"}${canonicalPath}`;

  const name = typeof p.name === "string" ? p.name : "";
  const rawDescription =
    (typeof p.description === "string" && p.description) ||
    (typeof p.meta_description === "string" && p.meta_description) ||
    (typeof p.short_description === "string" && p.short_description) ||
    (typeof p.full_description === "string" && p.full_description) ||
    "";
  const description = stripInternalLinkMarkdown(rawDescription);

  let pence = 0;
  if (typeof p.from_price_pence === "number") {
    pence = p.from_price_pence;
  } else if (typeof p.price_pence === "number") {
    pence = p.price_pence;
  } else if (typeof p.price === "number") {
    pence = p.price;
  }

  const formattedPrice = (pence / 100).toFixed(2);
  const availability = mapProductAvailability(
    p.availability as string | boolean | null | undefined,
  );

  const sku =
    (typeof p.product_code === "string" && p.product_code) ||
    (typeof p.sku === "string" && p.sku) ||
    undefined;

  const imageUrls = extractProductImageUrls(product);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    ...(imageUrls.length > 0 ? { image: imageUrls } : {}),
    brand: {
      "@type": "Brand",
      name: "Baileys Furniture",
    },
    url: productUrl,
    ...(sku ? { sku } : {}),
    offers: {
      "@type": "Offer",
      price: formattedPrice,
      priceCurrency: "GBP",
      availability,
      url: productUrl,
    },
  };
}

export type FaqJsonLdItem = {
  question: string;
  answer: string;
};

/**
 * Builds Schema.org `FAQPage` JSON-LD for product Q&A entries.
 * Returns `null` when fewer than 1 complete Question + Answer pair exists.
 */
export function buildFaqPageJsonLd(entries: readonly FaqJsonLdItem[]) {
  const mainEntity = entries
    .map((entry) => ({
      question: stripInternalLinkMarkdown(entry.question).trim(),
      answer: stripInternalLinkMarkdown(entry.answer).trim(),
    }))
    .filter((entry) => entry.question.length > 0 && entry.answer.length > 0)
    .map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: entry.answer,
      },
    }));

  if (mainEntity.length === 0) {
    return null;
  }

  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity,
  };
}
