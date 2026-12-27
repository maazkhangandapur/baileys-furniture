import type { MetadataRoute } from "next";

import { absoluteSiteUrl, getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  if (process.env.STAGING_DEPLOYMENT?.trim().toLowerCase() === "true") {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
    sitemap: absoluteSiteUrl("/sitemap.xml"),
    host: getSiteUrl().origin,
  };
}
