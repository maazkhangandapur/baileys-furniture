import type { Metadata } from "next";

import { HeroSlider } from "@/components/home/hero-slider";
import { HomeAssuranceSection } from "@/components/home/home-assurance-section";
import { HomeCollectionsSection } from "@/components/home/home-collections-section";
import { HomeFeaturedSection } from "@/components/home/home-featured-section";
import {
  getAllPublicProducts,
  getPublicCategories,
} from "@/lib/catalogue/repository";
import {
  buildHomeCollectionCards,
  buildSectionMinPrices,
  selectFeaturedHomeProducts,
} from "@/lib/home/merchandising";
import { buildInfoPageMetadata } from "@/lib/seo/info-page-metadata";
import {
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  resolveSiteUrl,
  serializeJsonLd,
} from "@/lib/seo/json-ld";

export const metadata: Metadata = buildInfoPageMetadata({
  title:
    "Baileys Furniture | Handcrafted British Beds, Sofas, Mattresses & Wardrobes",
  description:
    "Shop handcrafted British beds, pocket sprung mattresses, corner sofas, sofa beds, dining sets, and wardrobes. UK delivery from £10 with secure Stripe card & digital wallet checkout.",
  path: "/",
});

export default async function Home() {
  const [categories, products] = await Promise.all([
    getPublicCategories().catch(() => []),
    getAllPublicProducts().catch(() => []),
  ]);

  const sectionPrices = buildSectionMinPrices(products);
  const collections = buildHomeCollectionCards(categories, products);
  const featuredItems = selectFeaturedHomeProducts(products, 8);

  const siteUrl = resolveSiteUrl();
  const organizationJsonLd = buildOrganizationJsonLd(siteUrl);
  const websiteJsonLd = buildWebsiteJsonLd(siteUrl);

  return (
    <div className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(organizationJsonLd),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(websiteJsonLd),
        }}
      />
      <HeroSlider sectionPrices={sectionPrices} />
      <HomeCollectionsSection collections={collections} />
      <HomeFeaturedSection items={featuredItems} />
      <HomeAssuranceSection />
    </div>
  );
}
