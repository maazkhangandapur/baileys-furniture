import type { Metadata } from "next";

import { absoluteSiteUrl } from "@/lib/site-url";
import type { CategoryRow, ProductRow } from "@/types/database";
import {
  buildProductMetadataWithCanonical,
  type ProductMetadataMedia,
} from "./product-metadata-builder";

export type { ProductMetadataMedia };

const SITE_NAME = "Baileys Furniture";

function firstNonEmpty(...values: Array<string | null | undefined>): string {
  return values.find((value) => value?.trim())?.trim() ?? SITE_NAME;
}

function categoryRobots(category: CategoryRow): Metadata["robots"] {
  const directives = new Set(
    category.robots_directive.split(",").map((value) => value.trim()),
  );

  return {
    index: directives.has("index") && !directives.has("noindex"),
    follow: directives.has("follow") && !directives.has("nofollow"),
  };
}

export function categoryMetadata(category: CategoryRow): Metadata {
  const title = firstNonEmpty(category.seo_title, category.h1, category.label);
  const description = firstNonEmpty(
    category.meta_description,
    category.intro_copy,
    `Browse ${category.label} from ${SITE_NAME}.`,
  );
  const canonical = absoluteSiteUrl(category.url_path);

  return {
    title,
    description,
    alternates: { canonical },
    robots: categoryRobots(category),
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      url: canonical,
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export function productMetadata(
  product: ProductRow,
  media?: ProductMetadataMedia,
): Metadata {
  const canonical = absoluteSiteUrl(product.canonical_path);
  return buildProductMetadataWithCanonical(product, canonical, media);
}
