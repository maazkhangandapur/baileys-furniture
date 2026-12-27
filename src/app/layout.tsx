import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";

import { BasketProvider } from "@/components/basket/basket-provider";
import { WishlistProvider } from "@/components/wishlist/wishlist-provider";
import { SiteShell } from "@/components/layout/site-shell";
import { absoluteSiteUrl, getSiteUrl } from "@/lib/site-url";

import "./globals.css";

const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-display",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-body",
});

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
    <html
      lang="en-GB"
      className={`${cormorantGaramond.variable} ${plusJakartaSans.variable}`}
    >
      <body className="font-sans antialiased">
        <BasketProvider>
          <WishlistProvider>
            <SiteShell>{children}</SiteShell>
          </WishlistProvider>
        </BasketProvider>
      </body>
    </html>
  );
}
