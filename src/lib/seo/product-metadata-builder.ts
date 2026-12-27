import type { Metadata } from "next";
import type { ProductRow } from "../../types/database.ts";
import { stripInternalLinkMarkdown } from "./internal-links.ts";

const SITE_NAME = "Baileys Furniture";

export type ProductMetadataMedia = {
  primaryImageUrl?: string | null;
  primaryImageAlt?: string | null;
};

function firstNonEmpty(...values: Array<string | null | undefined>): string {
  return values.find((value) => value?.trim())?.trim() ?? SITE_NAME;
}

export function buildProductMetadataWithCanonical(
  product: Pick<
    ProductRow,
    "name" | "h1" | "seo_title" | "meta_description" | "short_description"
  > &
    Partial<
      Pick<
        ProductRow,
        "og_title" | "og_description" | "robots_directive" | "import_ready"
      >
    >,
  canonical: string,
  media?: ProductMetadataMedia,
): Metadata {
  const title = firstNonEmpty(product.seo_title, product.h1, product.name);
  const description = stripInternalLinkMarkdown(
    firstNonEmpty(
      product.meta_description,
      product.short_description,
      `View ${product.name} from ${SITE_NAME}.`,
    ),
  );
  const ogTitle = firstNonEmpty(product.og_title, title);
  const ogDescription = stripInternalLinkMarkdown(
    firstNonEmpty(product.og_description, description),
  );
  const robots =
    product.import_ready === false
      ? { index: false, follow: false }
      : product.robots_directive === "noindex,follow"
        ? { index: false, follow: true }
        : { index: true, follow: true };
  const primaryImageUrl = media?.primaryImageUrl?.trim() || null;
  const primaryImageAlt = media?.primaryImageAlt?.trim() || ogTitle;

  return {
    title,
    description,
    alternates: { canonical },
    robots,
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: ogTitle,
      description: ogDescription,
      url: canonical,
      ...(primaryImageUrl
        ? {
            images: [
              {
                url: primaryImageUrl,
                alt: primaryImageAlt,
              },
            ],
          }
        : {}),
    },
    twitter: {
      card: primaryImageUrl ? "summary_large_image" : "summary",
      title: ogTitle,
      description: ogDescription,
      ...(primaryImageUrl ? { images: [primaryImageUrl] } : {}),
    },
  };
}
