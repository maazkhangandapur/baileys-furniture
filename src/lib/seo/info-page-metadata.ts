import type { Metadata } from "next";

import { resolveSiteUrl } from "./json-ld.ts";

type InfoPageMetadataInput = Readonly<{
  title: string;
  description: string;
  path: "/" | `/${string}/`;
}>;

/**
 * Builds static Metadata with trailing-slash canonical URL and OpenGraph tags
 * for storefront customer info & UK legal pages.
 */
export function buildInfoPageMetadata({
  title,
  description,
  path,
}: InfoPageMetadataInput): Metadata {
  const siteUrl = resolveSiteUrl();
  const canonicalUrl = `${siteUrl}${path}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      type: "website",
      siteName: "Baileys Furniture",
      title,
      description,
      url: canonicalUrl,
    },
  };
}
