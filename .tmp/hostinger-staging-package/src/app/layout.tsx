import type { Metadata } from "next";

import { BasketProvider } from "@/components/basket/basket-provider";
import { SiteShell } from "@/components/layout/site-shell";
import { absoluteSiteUrl, getSiteUrl } from "@/lib/site-url";

import "./globals.css";

const stagingDeployment =
  process.env.STAGING_DEPLOYMENT?.trim().toLowerCase() === "true";

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: "Baileys Furniture",
  description: "Quality furniture for homes across our UK delivery area.",
  alternates: { canonical: absoluteSiteUrl("/") },
  openGraph: {
    type: "website",
    siteName: "Baileys Furniture",
    title: "Baileys Furniture",
    description: "Quality furniture for homes across our UK delivery area.",
    url: absoluteSiteUrl("/"),
  },
  robots: stagingDeployment
    ? { index: false, follow: false, nocache: true }
    : { index: true, follow: true },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB">
      <body>
        <BasketProvider>
          <SiteShell>{children}</SiteShell>
        </BasketProvider>
      </body>
    </html>
  );
}
