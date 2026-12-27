import type { MetadataRoute } from "next";

import {
  getPublicCategoryRoutes,
  getPublicProductRoutes,
} from "@/lib/catalogue/repository";
import { absoluteSiteUrl } from "@/lib/site-url";

const staticInfoRoutes = [
  "/faq/",
  "/returns/",
  "/privacy-policy/",
  "/terms/",
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categoryRoutes, productRoutes] = await Promise.all([
    getPublicCategoryRoutes(),
    getPublicProductRoutes(),
  ]);

  const entries: MetadataRoute.Sitemap = [
    {
      url: absoluteSiteUrl("/"),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...staticInfoRoutes.map((routePath) => ({
      url: absoluteSiteUrl(routePath),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...categoryRoutes.map((route) => ({
      url: absoluteSiteUrl(route.url_path),
      lastModified: route.updated_at,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...productRoutes.map((route) => ({
      url: absoluteSiteUrl(route.canonical_path),
      lastModified: route.updated_at,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];

  return [...new Map(entries.map((entry) => [entry.url, entry])).values()];
}
