import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const gallerySyncModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "catalogue", "gallery-sync.ts"),
  ).href
);
const jsonLdModule = await import(
  pathToFileURL(path.join(repositoryRoot, "src", "lib", "seo", "json-ld.ts"))
    .href
);
const metadataModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "seo", "product-metadata-builder.ts"),
  ).href
);
const basketModelModule = await import(
  pathToFileURL(path.join(repositoryRoot, "src", "lib", "basket", "model.ts"))
    .href
);
const basketValidateModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "basket", "validate.ts"),
  ).href
);

const {
  filterGalleryImagesForOptionValues,
  findGalleryImageForOptionValues,
  resolveProductImageForSelections,
  sortAndMapProductGalleryImages,
} = gallerySyncModule;
const { buildProductJsonLd } = jsonLdModule;
const { buildProductMetadataWithCanonical } = metadataModule;
const { createBasketLine } = basketModelModule;
const { validateBasketAgainstCatalogue } = basketValidateModule;

test("sortAndMapProductGalleryImages orders primary first, then sort_order, then created_at", () => {
  const ordered = sortAndMapProductGalleryImages([
    {
      id: "img-3",
      public_url: "https://cdn.example.supabase.co/storage/v1/object/public/product-images/3.webp",
      alt_text: "Detail",
      sort_order: 2,
      is_primary: false,
      option_value_id: null,
      created_at: "2026-12-12T10:00:00Z",
    },
    {
      id: "img-1",
      public_url: "https://cdn.example.supabase.co/storage/v1/object/public/product-images/1.webp",
      alt_text: "Front primary",
      sort_order: 5,
      is_primary: true,
      option_value_id: null,
      created_at: "2026-12-12T10:02:00Z",
    },
    {
      id: "img-2",
      public_url: "https://cdn.example.supabase.co/storage/v1/object/public/product-images/2.webp",
      alt_text: "Side angle",
      sort_order: 1,
      is_primary: false,
      option_value_id: "11111111-1111-4111-8111-111111111111",
      created_at: "2026-12-12T10:01:00Z",
    },
  ]);

  assert.deepEqual(
    ordered.map((img) => img.id),
    ["img-1", "img-2", "img-3"],
  );
  assert.equal(ordered[0].isPrimary, true);
  assert.equal(ordered[1].optionValueId, "11111111-1111-4111-8111-111111111111");
});

test("findGalleryImageForOptionValues and resolveProductImageForSelections prioritize variant-matched images", () => {
  const silverId = "11111111-1111-4111-8111-111111111111";
  const charcoalId = "22222222-2222-4222-8222-222222222222";
  const unlinkedSizeId = "33333333-3333-4333-8333-333333333333";

  const images = [
    {
      id: "img-primary",
      publicUrl: "https://example.supabase.co/storage/v1/object/public/product-images/primary.webp",
      altText: "Primary hero",
      sortOrder: 0,
      isPrimary: true,
      optionValueId: null,
    },
    {
      id: "img-silver",
      publicUrl: "https://example.supabase.co/storage/v1/object/public/product-images/silver.webp",
      altText: "Silver crushed velvet",
      sortOrder: 1,
      isPrimary: false,
      optionValueId: silverId,
    },
    {
      id: "img-charcoal",
      publicUrl: "https://example.supabase.co/storage/v1/object/public/product-images/charcoal.webp",
      altText: "Charcoal plush velvet",
      sortOrder: 2,
      isPrimary: false,
      optionValueId: charcoalId,
    },
  ];

  assert.equal(
    findGalleryImageForOptionValues(images, [unlinkedSizeId, charcoalId])?.id,
    "img-charcoal",
  );
  assert.equal(
    findGalleryImageForOptionValues(images, [unlinkedSizeId]),
    null,
  );

  assert.deepEqual(
    resolveProductImageForSelections(images, images[0].publicUrl, [silverId]),
    {
      url: images[1].publicUrl,
      alt: "Silver crushed velvet",
    },
  );

  assert.deepEqual(
    resolveProductImageForSelections(images, images[0].publicUrl, [unlinkedSizeId]),
    {
      url: images[0].publicUrl,
      alt: "Primary hero",
    },
  );
});

test("filterGalleryImagesForOptionValues ranks variant images before general images and isolates unmatched variants", async () => {
  const silverId = "11111111-1111-4111-8111-111111111111";
  const charcoalId = "22222222-2222-4222-8222-222222222222";
  const beigeId = "44444444-4444-4444-8444-444444444444";

  const mixedGallery = [
    {
      id: "img-general-primary",
      publicUrl: "https://example.supabase.co/storage/v1/object/public/product-images/hero.webp",
      altText: "Front hero",
      sortOrder: 0,
      isPrimary: true,
      optionValueId: null,
    },
    {
      id: "img-silver",
      publicUrl: "https://example.supabase.co/storage/v1/object/public/product-images/silver.webp",
      altText: "Silver",
      sortOrder: 1,
      isPrimary: false,
      optionValueId: silverId,
    },
    {
      id: "img-silver-detail",
      publicUrl: "https://example.supabase.co/storage/v1/object/public/product-images/silver-detail.webp",
      altText: "Silver detail",
      sortOrder: 2,
      isPrimary: false,
      optionValueId: silverId,
    },
    {
      id: "img-charcoal",
      publicUrl: "https://example.supabase.co/storage/v1/object/public/product-images/charcoal.webp",
      altText: "Charcoal",
      sortOrder: 3,
      isPrimary: false,
      optionValueId: charcoalId,
    },
    {
      id: "img-general-dimensions",
      publicUrl: "https://example.supabase.co/storage/v1/object/public/product-images/dims.webp",
      altText: "Dimensions diagram",
      sortOrder: 4,
      isPrimary: false,
      optionValueId: null,
    },
  ];

  // Empty selection returns full gallery unchanged
  assert.deepEqual(
    filterGalleryImagesForOptionValues(mixedGallery, []).map((i) => i.id),
    [
      "img-general-primary",
      "img-silver",
      "img-silver-detail",
      "img-charcoal",
      "img-general-dimensions",
    ],
  );

  // Selected Silver ranks Silver images first (preserving relative order), followed by general images, excluding Charcoal
  assert.deepEqual(
    filterGalleryImagesForOptionValues(mixedGallery, [silverId]).map((i) => i.id),
    [
      "img-silver",
      "img-silver-detail",
      "img-general-primary",
      "img-general-dimensions",
    ],
  );

  // Selected unmatched Beige still includes general images, excluding variant-specific Silver & Charcoal
  assert.deepEqual(
    filterGalleryImagesForOptionValues(mixedGallery, [beigeId]).map((i) => i.id),
    ["img-general-primary", "img-general-dimensions"],
  );

  // When only variant-linked images exist and selected variant has no match, return [] (do not leak other variant photos)
  const variantOnlyGallery = [mixedGallery[1], mixedGallery[3]];
  assert.deepEqual(
    filterGalleryImagesForOptionValues(variantOnlyGallery, [beigeId]),
    [],
  );

  // Empty gallery stays empty for CategorySilhouette fallback
  assert.deepEqual(filterGalleryImagesForOptionValues([], [silverId]), []);

  // Initial mount prefers variant-matched image even when general defaultPrimaryId is present
  const interactiveSource = await readFile(
    path.join(
      repositoryRoot,
      "src",
      "components",
      "catalogue",
      "product-detail-interactive.tsx",
    ),
    "utf8",
  );
  assert.match(
    interactiveSource,
    /if\s*\(meta\.isInitial\)\s*\{[\s\S]*if\s*\(nextMatchedId\)\s*\{\s*setActiveImageId\(nextMatchedId\);/,
  );
});

test("buildProductJsonLd includes ordered image URLs when images exist and omits when empty", () => {
  const baseProduct = {
    name: "Windsor Chesterfield Bed",
    meta_description: "Handcrafted upholstery.",
    from_price_pence: 54900,
    availability: "available",
    canonical_path: "/beds/windsor-chesterfield-bed/",
    product_code: "BF-P001",
  };

  const withImages = buildProductJsonLd(
    {
      product: baseProduct,
      images: [
        { publicUrl: "https://cdn.example.supabase.co/storage/v1/object/public/product-images/a.webp" },
        { publicUrl: "https://cdn.example.supabase.co/storage/v1/object/public/product-images/b.webp" },
      ],
    },
    "https://baileysfurniture.co.uk",
  );

  assert.deepEqual(withImages.image, [
    "https://cdn.example.supabase.co/storage/v1/object/public/product-images/a.webp",
    "https://cdn.example.supabase.co/storage/v1/object/public/product-images/b.webp",
  ]);

  const withoutImages = buildProductJsonLd(
    { product: baseProduct, images: [] },
    "https://baileysfurniture.co.uk",
  );
  assert.equal("image" in withoutImages, false);
});

test("productMetadata sets openGraph.images and summary_large_image when primary image exists", async () => {
  const metadataSource = await readFile(
    path.join(repositoryRoot, "src", "lib", "seo", "catalogue-metadata.ts"),
    "utf8",
  );
  assert.match(metadataSource, /buildProductMetadataWithCanonical/);

  const mockProduct = {
    name: "Windsor Chesterfield Bed",
    h1: "Windsor Chesterfield Bed",
    seo_title: "Windsor Chesterfield Bed | Baileys Furniture",
    meta_description: "Handcrafted British upholstered bed.",
    short_description: "Luxury bed.",
    canonical_path: "/beds/windsor-chesterfield-bed/",
  };

  const withMedia = buildProductMetadataWithCanonical(
    mockProduct,
    "https://baileysfurniture.co.uk/beds/windsor-chesterfield-bed/",
    {
      primaryImageUrl:
        "https://cdn.example.supabase.co/storage/v1/object/public/product-images/front.webp",
      primaryImageAlt: "Windsor bed front view",
    },
  );

  assert.deepEqual(withMedia.openGraph?.images, [
    {
      url: "https://cdn.example.supabase.co/storage/v1/object/public/product-images/front.webp",
      alt: "Windsor bed front view",
    },
  ]);
  assert.equal(withMedia.twitter?.card, "summary_large_image");
  assert.deepEqual(withMedia.twitter?.images, [
    "https://cdn.example.supabase.co/storage/v1/object/public/product-images/front.webp",
  ]);

  const withoutMedia = buildProductMetadataWithCanonical(
    mockProduct,
    "https://baileysfurniture.co.uk/beds/windsor-chesterfield-bed/",
  );
  assert.equal(withoutMedia.openGraph?.images, undefined);
  assert.equal(withoutMedia.twitter?.card, "summary");
});

test("BasketDisplaySnapshot and ValidatedBasketLine resolve variant and primary imageUrl cleanly", async () => {
  const variantValueId = "10000000-0000-4000-8000-000000000010";
  const otherValueId = "10000000-0000-4000-8000-000000000011";
  const groupId = "10000000-0000-4000-8000-000000000001";
  const productId = "10000000-0000-4000-8000-000000000099";

  const lineWithImage = createBasketLine({
    productCode: "BF-P001",
    selectedOptionValueIds: [variantValueId],
    optionValueQuantities: {},
    companionItems: [],
    snapshot: {
      productName: "Windsor Bed",
      canonicalPath: "/products/windsor-bed/",
      selections: [{ group: "Colour", value: "Charcoal" }],
      imageUrl:
        "https://cdn.example.supabase.co/storage/v1/object/public/product-images/charcoal.webp",
    },
  });
  assert.equal(
    lineWithImage.snapshot?.imageUrl,
    "https://cdn.example.supabase.co/storage/v1/object/public/product-images/charcoal.webp",
  );

  assert.throws(
    () =>
      createBasketLine({
        productCode: "BF-P001",
        selectedOptionValueIds: [],
        optionValueQuantities: {},
        companionItems: [],
        snapshot: {
          productName: "Windsor Bed",
          canonicalPath: "/products/windsor-bed/",
          selections: [],
          imageUrl: "javascript:alert(1)",
        },
      }),
    /snapshot is invalid/i,
  );

  const mockDetail = {
    product: {
      id: productId,
      product_code: "BF-P001",
      name: "Windsor Bed",
      canonical_path: "/products/windsor-bed/",
      section: "Beds",
      subcategory_collection: "Chesterfield Beds",
      availability: "available",
      cod_eligible: true,
      pricing_basis: "Base price",
      from_price_pence: 25000,
    },
    images: [
      {
        id: "img-primary",
        publicUrl: "https://cdn.example.supabase.co/storage/v1/object/public/product-images/primary.webp",
        altText: "Primary",
        sortOrder: 0,
        isPrimary: true,
        optionValueId: null,
      },
      {
        id: "img-variant",
        publicUrl: "https://cdn.example.supabase.co/storage/v1/object/public/product-images/charcoal.webp",
        altText: "Charcoal",
        sortOrder: 1,
        isPrimary: false,
        optionValueId: variantValueId,
      },
    ],
    primaryImageUrl:
      "https://cdn.example.supabase.co/storage/v1/object/public/product-images/primary.webp",
    options: [
      {
        id: groupId,
        option_group_code: "COLOUR",
        product_id: productId,
        product_model: "Variants only",
        option_kind: "VARIANT",
        group_name: "Colour",
        display_order: 1,
        creates_separate_url: false,
        raw_configuration_source: null,
        implementation_rule: "Select 1",
        values: [
          {
            id: variantValueId,
            option_group_id: groupId,
            value_key: "charcoal",
            label: "Charcoal",
            display_order: 1,
            is_active: true,
          },
          {
            id: otherValueId,
            option_group_id: groupId,
            value_key: "silver",
            label: "Silver",
            display_order: 2,
            is_active: true,
          },
        ],
      },
    ],
    prices: [
      {
        id: "price-1",
        price_code: "BASE",
        product_id: productId,
        pricing_basis: "Base price",
        price_key: "base",
        price_label: "Base",
        price_pence: 25000,
        from_price_pence: 25000,
        currency_code: "GBP",
      },
    ],
    materialPriceAdjustments: [],
    applicableBedAddons: [],
    wardrobeAddons: [],
    fixedComponents: [],
  };

  const validated = await validateBasketAgainstCatalogue(
    {
      lines: [
        {
          productCode: "BF-P001",
          selectedOptionValueIds: [variantValueId],
          optionValueQuantities: {},
          quantity: 1,
          companionItems: [],
        },
        {
          productCode: "BF-P001",
          selectedOptionValueIds: [otherValueId],
          optionValueQuantities: {},
          quantity: 1,
          companionItems: [],
        },
      ],
    },
    async () => mockDetail,
  );

  assert.equal(
    validated.lines[0].imageUrl,
    "https://cdn.example.supabase.co/storage/v1/object/public/product-images/charcoal.webp",
  );
  assert.equal(
    validated.lines[1].imageUrl,
    "https://cdn.example.supabase.co/storage/v1/object/public/product-images/primary.webp",
  );
});

test("storefront components consolidate silhouette and wire gallery, cards, search, basket, and wishlist images", async () => {
  const [
    productCardSource,
    searchPageSource,
    pdpSource,
    interactiveSource,
    gallerySource,
    basketPageSource,
    headerSource,
  ] = await Promise.all([
    readFile(
      path.join(repositoryRoot, "src", "components", "catalogue", "product-card.tsx"),
      "utf8",
    ),
    readFile(path.join(repositoryRoot, "src", "app", "search", "page.tsx"), "utf8"),
    readFile(
      path.join(repositoryRoot, "src", "app", "products", "[slug]", "page.tsx"),
      "utf8",
    ),
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "components",
        "catalogue",
        "product-detail-interactive.tsx",
      ),
      "utf8",
    ),
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "components",
        "catalogue",
        "product-gallery.tsx",
      ),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "components", "basket", "basket-page.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "components", "layout", "site-header.tsx"),
      "utf8",
    ),
  ]);

  // Duplicate silhouettes removed from product-card and PDP
  assert.doesNotMatch(productCardSource, /export function CategorySilhouette/);
  assert.doesNotMatch(pdpSource, /function ProductSilhouette/);
  assert.doesNotMatch(pdpSource, /Main Front View/);

  // Image components & fallbacks wired cleanly
  assert.match(productCardSource, /from "next\/image"/);
  assert.match(productCardSource, /CategorySilhouette/);
  assert.match(productCardSource, /image: primaryImageUrl/);

  assert.match(searchPageSource, /<ProductCard/);
  assert.match(searchPageSource, /product\.primaryImageUrl/);

  assert.match(pdpSource, /ProductDetailInteractive/);
  assert.match(pdpSource, /buildProductJsonLd\(detail,\s*siteUrl\)/);
  assert.match(pdpSource, /primaryImageUrl:\s*data\.detail\.primaryImageUrl/);

  assert.match(interactiveSource, /findGalleryImageForOptionValues/);
  assert.match(interactiveSource, /<Suspense fallback=\{<ProductConfiguratorSkeleton \/>\}>/);
  assert.match(gallerySource, /Previous product photo/);
  assert.match(gallerySource, /Next product photo/);
  assert.match(gallerySource, /CategorySilhouette/);

  assert.match(basketPageSource, /lineImageUrl/);
  assert.match(basketPageSource, /from "next\/image"/);
  assert.match(headerSource, /item\.image/);
});
