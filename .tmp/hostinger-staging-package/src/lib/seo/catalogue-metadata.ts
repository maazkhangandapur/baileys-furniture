import type { Metadata } from "next";

import { absoluteSiteUrl } from "@/lib/site-url";
import type { CategoryRow, ProductRow } from "@/types/database";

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

export function productMetadata(product: ProductRow): Metadata {
  const title = firstNonEmpty(product.seo_title, product.h1, product.name);
  const description = firstNonEmpty(
    product.meta_description,
    product.short_description,
    `View ${product.name} from ${SITE_NAME}.`,
  );
  const canonical = absoluteSiteUrl(product.canonical_path);

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true },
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
