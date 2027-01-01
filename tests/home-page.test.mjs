import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const merchandisingModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "home", "merchandising.ts"),
  ).href
);

const {
  CURATED_COLLECTION_IMAGES,
  buildHomeCollectionCards,
  buildSectionMinPrices,
  resolveCollectionImage,
  selectFeaturedHomeProducts,
} = merchandisingModule;

function makeProduct(overrides = {}) {
  return {
    id: "prod-1",
    product_code: "BF-P001",
    section: "Beds",
    subcategory_collection: "Divan Beds",
    name: "Windsor Divan Bed",
    slug: "windsor-divan-bed",
    canonical_path: "/products/windsor-divan-bed/",
    primary_category_id: "cat-beds",
    h1: "Windsor Divan Bed",
    primary_keyword: "windsor divan bed",
    secondary_keywords: "",
    seo_title: "Windsor Divan Bed",
    seo_title_length: 17,
    meta_description: "",
    meta_description_length: 0,
    short_description: "Handcrafted British divan bed.",
    full_description: "",
    key_features: "",
    confirmed_specs: "",
    raw_variants_addons: "",
    internal_link_targets: "",
    faq_prompts: "",
    technical_notes: null,
    source_url_1: null,
    source_url_2: null,
    seo_status: "ready",
    content_risk: "low",
    pricing_basis: "per_size",
    from_price_pence: 29900,
    pricing_notes: null,
    pricing_source_product_name: null,
    seo_qa_status: "passed",
    import_ready: true,
    availability: "available",
    cod_eligible: true,
    created_at: "2026-10-01T00:00:00Z",
    updated_at: "2026-10-01T00:00:00Z",
    dimensions: null,
    og_title: null,
    og_description: null,
    robots_directive: "index,follow",
    primaryImageUrl: null,
    primaryImageAlt: null,
    ...overrides,
  };
}

test("buildSectionMinPrices and buildHomeCollectionCards build all 7 core collections with prices and counts", () => {
  const categories = [
    {
      id: "cat-beds",
      page_level: "Main Category",
      url_path: "/beds/",
      product_count: 24,
    },
    {
      id: "cat-sofas",
      page_level: "Main Category",
      url_path: "/sofas/",
      product_count: 15,
    },
  ];

  const products = [
    makeProduct({ id: "b1", section: "Beds", from_price_pence: 39900 }),
    makeProduct({ id: "b2", section: "Beds", from_price_pence: 24900 }),
    makeProduct({ id: "m1", section: "Mattresses", from_price_pence: 17900 }),
    makeProduct({ id: "s1", section: "Sofas", from_price_pence: 49900 }),
  ];

  const minPrices = buildSectionMinPrices(products);
  assert.equal(minPrices.Beds, 24900);
  assert.equal(minPrices.Mattresses, 17900);
  assert.equal(minPrices.Sofas, 49900);

  const cards = buildHomeCollectionCards(categories, products);
  assert.equal(cards.length, 7);
  assert.deepEqual(
    cards.map((c) => c.name),
    [
      "Beds",
      "Mattresses",
      "Wardrobes",
      "Sofas",
      "Sofa Beds",
      "Dining Tables",
      "Occasional Furniture",
    ],
  );

  const bedsCard = cards.find((c) => c.section === "Beds");
  assert.equal(bedsCard.productCount, 24);
  assert.equal(bedsCard.fromPricePence, 24900);
  assert.ok(bedsCard.subLinks.length > 0);

  const mattressesCard = cards.find((c) => c.section === "Mattresses");
  assert.equal(mattressesCard.productCount, 1);
  assert.equal(mattressesCard.fromPricePence, 17900);
});

test("selectFeaturedHomeProducts prioritizes available imaged items evenly across sections", () => {
  const products = [
    makeProduct({
      id: "bed-no-img",
      section: "Beds",
      name: "Aardvark Bed",
      primaryImageUrl: null,
    }),
    makeProduct({
      id: "bed-with-img",
      section: "Beds",
      name: "Zebra Bed",
      primaryImageUrl: "https://example.supabase.co/storage/v1/object/public/product-images/bed.webp",
    }),
    makeProduct({
      id: "bed-oos",
      section: "Beds",
      availability: "out_of_stock",
      primaryImageUrl: "https://example.supabase.co/storage/v1/object/public/product-images/oos.webp",
    }),
    makeProduct({
      id: "mattress-1",
      section: "Mattresses",
      name: "Orthopaedic Mattress",
      primaryImageUrl: "https://example.supabase.co/storage/v1/object/public/product-images/mat.webp",
    }),
    makeProduct({
      id: "sofa-1",
      section: "Sofas",
      name: "Dylan Corner Sofa",
    }),
  ];

  const featured = selectFeaturedHomeProducts(products, 3);
  assert.equal(featured.length, 3);
  assert.deepEqual(
    featured.map((item) => item.product.id),
    ["bed-with-img", "mattress-1", "sofa-1"],
  );
});

test("HeroSlider renders single active H1, mobile arrow clearance, reduced-motion guard, and shoppable Slide 3", async () => {
  const heroSource = await readFile(
    path.join(repositoryRoot, "src", "components", "home", "hero-slider.tsx"),
    "utf8",
  );

  // Active slide renders <h1> while inactive slides render <h2>
  assert.match(heroSource, /\{isActive\s*\?\s*\(\s*<h1/);
  assert.match(heroSource, /\)\s*:\s*\(\s*<h2/);

  // Side arrows hidden below sm + safe content inset + mobile bottom arrow controls
  assert.match(heroSource, /hidden sm:flex/);
  assert.match(heroSource, /flex sm:hidden/);
  assert.match(heroSource, /sm:px-20/);

  // Reduced-motion opt-out and stable interval dependencies
  assert.match(heroSource, /prefers-reduced-motion: reduce/);
  assert.match(
    heroSource,
    /\[isPaused,\s*prefersReducedMotion,\s*totalSlides\]/,
  );

  // Shoppable Slide 3 CTA
  assert.match(heroSource, /ctaHref:\s*"\/mattresses\/"/);
});

test("Home page exports metadata, uses cached storefront loaders, renders luxury sections, and aligns SiteHeader bar", async () => {
  const [homeSource, headerSource] = await Promise.all([
    readFile(path.join(repositoryRoot, "src", "app", "page.tsx"), "utf8"),
    readFile(
      path.join(repositoryRoot, "src", "components", "layout", "site-header.tsx"),
      "utf8",
    ),
  ]);

  assert.match(homeSource, /export const metadata: Metadata = buildInfoPageMetadata/);
  assert.match(homeSource, /path:\s*"\/"/);
  assert.match(homeSource, /getPublicCategories/);
  assert.match(homeSource, /getAllPublicProducts/);
  assert.match(homeSource, /HomeCollectionsSection/);
  assert.match(homeSource, /HomeFeaturedSection/);
  assert.match(homeSource, /HomeAssuranceSection/);
  assert.match(homeSource, /buildOrganizationJsonLd/);
  assert.match(homeSource, /buildWebsiteJsonLd/);

  assert.match(headerSource, /UK Delivery from £10/);
  assert.match(headerSource, /Card &amp; Digital Wallets Accepted/);
  assert.doesNotMatch(headerSource, /Free Delivery on Eligible UK Postcodes/);
});

test("RootLayout and globals.css configure Cormorant_Garamond + Plus_Jakarta_Sans and HomeAssuranceSection renders 4 pillars", async () => {
  const [layoutSrc, globalsSrc, assuranceSrc] = await Promise.all([
    readFile(path.join(repositoryRoot, "src", "app", "layout.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "globals.css"), "utf8"),
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "components",
        "home",
        "home-assurance-section.tsx",
      ),
      "utf8",
    ),
  ]);

  assert.match(layoutSrc, /Cormorant_Garamond/);
  assert.match(layoutSrc, /Plus_Jakarta_Sans/);
  assert.match(layoutSrc, /display:\s*"swap"/);
  assert.match(globalsSrc, /@theme inline/);
  assert.match(globalsSrc, /--font-serif/);
  assert.match(globalsSrc, /--font-sans/);

  assert.match(assuranceSrc, /01 · Nationwide Dispatch/);
  assert.match(assuranceSrc, /02 · Protected Checkout/);
  assert.match(assuranceSrc, /Card &amp; Digital Wallets/);
  assert.match(assuranceSrc, /03 · Craftsmanship Cover/);
  assert.match(assuranceSrc, /04 · UK Care &amp; Returns/);
  assert.match(assuranceSrc, /\/track-order\//);
  assert.match(assuranceSrc, /\/faq\//);
  assert.match(assuranceSrc, /\/returns\//);
  assert.match(assuranceSrc, /bg-\[#192721\]/);
  assert.match(assuranceSrc, /bg-\[#21332B\]/);
  assert.match(assuranceSrc, /border-\[#C8A45D\]\/40/);

  const [collectionsSrc, featuredSrc] = await Promise.all([
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "components",
        "home",
        "home-collections-section.tsx",
      ),
      "utf8",
    ),
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "components",
        "home",
        "home-featured-section.tsx",
      ),
      "utf8",
    ),
  ]);

  assert.match(collectionsSrc, /bg-\[#EFEAE0\]/);
  assert.match(collectionsSrc, /border-\[#D5CEC2\]/);
  assert.match(collectionsSrc, /bg-\[#E4DDD0\]/);
  assert.match(collectionsSrc, /rounded-3xl/);
  assert.match(collectionsSrc, /rounded-2xl/);
  assert.match(collectionsSrc, /aspect-\[16\/10\]/);
  assert.match(collectionsSrc, /import Image from "next\/image"/);
  assert.match(featuredSrc, /bg-\[#FAF7F2\]/);
  assert.match(featuredSrc, /bg-\[#192721\]/);
});

test("buildHomeCollectionCards and resolveCollectionImage resolve curated -> product image -> null fallback", () => {
  assert.equal(typeof CURATED_COLLECTION_IMAGES, "object");

  const products = [
    makeProduct({
      id: "bed-made-to-order",
      section: "Beds",
      name: "Made-To-Order Divan",
      availability: "made_to_order",
      primaryImageUrl: "https://example.supabase.co/storage/v1/object/public/product-images/beds-mto.webp",
    }),
    makeProduct({
      id: "bed-available",
      section: "Beds",
      name: "Windsor Plush Divan",
      availability: "available",
      primaryImageUrl: "https://example.supabase.co/storage/v1/object/public/product-images/beds-live.webp",
    }),
    makeProduct({
      id: "mattress-available",
      section: "Mattresses",
      name: "Ortho Pocket Mattress",
      availability: "available",
      primaryImageUrl: "https://example.supabase.co/storage/v1/object/public/product-images/mattress.webp",
    }),
    makeProduct({
      id: "sofa-no-image",
      section: "Sofas",
      name: "Mayfair Chesterfield",
      availability: "available",
      primaryImageUrl: null,
    }),
  ];

  // Priority 1: curated local map overrides uploaded product image
  const bedsCurated = resolveCollectionImage("beds", "Beds", "Beds", products, {
    beds: "/images/collections/beds.webp",
  });
  assert.deepEqual(bedsCurated, {
    imageUrl: "/images/collections/beds.webp",
    imageAlt: "Beds furniture collection",
  });

  // Priority 2: prefers available product primaryImageUrl when no curated image exists
  const cards = buildHomeCollectionCards([], products, {
    mattresses: "/images/collections/mattresses.webp",
  });

  const bedsCard = cards.find((card) => card.section === "Beds");
  assert.equal(
    bedsCard.imageUrl,
    "https://example.supabase.co/storage/v1/object/public/product-images/beds-live.webp",
  );
  assert.equal(bedsCard.imageAlt, "Windsor Plush Divan");

  const mattressesCard = cards.find((card) => card.section === "Mattresses");
  assert.equal(mattressesCard.imageUrl, "/images/collections/mattresses.webp");
  assert.equal(mattressesCard.imageAlt, "Mattresses furniture collection");

  // Priority 3: null fallback when neither curated nor product image exists
  const sofasCard = cards.find((card) => card.section === "Sofas");
  assert.equal(sofasCard.imageUrl, null);
  assert.equal(sofasCard.imageAlt, null);
});


