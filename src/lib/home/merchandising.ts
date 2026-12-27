import type {
  CatalogueSection,
  CategoryRow,
  ProductCategoryRow,
} from "../../types/database.ts";
import type {
  CategoryProductListItem,
  PublicProductWithImage,
} from "../catalogue/types.ts";
import { navigationCategories, type SubLink } from "../catalogue/navigation.ts";

export type HomeCollectionCard = Readonly<{
  section: CatalogueSection;
  name: string;
  href: string;
  description: string;
  productCount: number;
  fromPricePence: number | null;
  imageUrl: string | null;
  imageAlt: string | null;
  subLinks: readonly SubLink[];
}>;

/**
 * Static map of curated collection card photos under `/images/collections/`.
 * Populated only for files verified to exist in `public/images/collections/` so
 * Next.js image optimization never requests missing assets.
 */
export const CURATED_COLLECTION_IMAGES: Partial<Record<string, string>> = {};

export function resolveCollectionSlug(href: string): string {
  return href.replace(/^\/+|\/+$/g, "");
}

export function resolveCollectionImage(
  slug: string,
  section: CatalogueSection,
  collectionName: string,
  products: readonly PublicProductWithImage[],
  curatedImages: Partial<Record<string, string>> = CURATED_COLLECTION_IMAGES,
): { imageUrl: string | null; imageAlt: string | null } {
  const curatedUrl = curatedImages[slug]?.trim();
  if (curatedUrl) {
    return {
      imageUrl: curatedUrl,
      imageAlt: `${collectionName} furniture collection`,
    };
  }

  const sectionProducts = products.filter(
    (product) => product.section === section && Boolean(product.primaryImageUrl?.trim()),
  );
  const preferredProduct =
    sectionProducts.find((product) => product.availability === "available") ??
    sectionProducts[0];

  if (preferredProduct?.primaryImageUrl?.trim()) {
    return {
      imageUrl: preferredProduct.primaryImageUrl.trim(),
      imageAlt: preferredProduct.name || `${collectionName} furniture collection`,
    };
  }

  return { imageUrl: null, imageAlt: null };
}

const SECTION_DESCRIPTIONS: Record<CatalogueSection, string> = {
  Beds: "Handcrafted divan, ottoman storage, upholstered, timber, and metal bed frames built for British bedrooms.",
  Mattresses:
    "Pocket sprung, memory foam, and orthopaedic sleep surfaces backed by a 2-year warranty.",
  Wardrobes:
    "Mirrored sliding wardrobes, hinged sets, and coordinated bedroom storage in oak, grey, white, and black finishes.",
  Sofas:
    "Curated corner suites, 3-seater and 2-seater fabric sofas designed for everyday British home comfort.",
  "Sofa Beds":
    "Convertible guest-ready sofa beds blending lounge comfort with effortless fold-out sleeping space.",
  "Dining Tables":
    "Two-seater to six-seater dining sets crafted for everyday family meals and entertaining.",
  "Occasional Furniture":
    "Finishing touches including coffee tables and media units to tie your living room together.",
};

const SECTION_ORDER: readonly CatalogueSection[] = [
  "Beds",
  "Mattresses",
  "Sofas",
  "Wardrobes",
  "Sofa Beds",
  "Dining Tables",
  "Occasional Furniture",
];

function resolveNavSection(href: string): CatalogueSection {
  switch (href) {
    case "/beds/":
      return "Beds";
    case "/mattresses/":
      return "Mattresses";
    case "/wardrobes/":
      return "Wardrobes";
    case "/sofas/":
      return "Sofas";
    case "/sofa-beds/":
      return "Sofa Beds";
    case "/dining-tables/":
      return "Dining Tables";
    case "/occasional-furniture/":
    default:
      return "Occasional Furniture";
  }
}

/**
 * Computes minimum `from_price_pence` per catalogue section from available
 * public products (omitting invalid/non-positive prices).
 */
export function buildSectionMinPrices(
  products: readonly PublicProductWithImage[],
): Partial<Record<CatalogueSection, number>> {
  const minPrices: Partial<Record<CatalogueSection, number>> = {};

  for (const product of products) {
    if (product.from_price_pence <= 0) continue;
    const current = minPrices[product.section];
    if (current === undefined || product.from_price_pence < current) {
      minPrices[product.section] = product.from_price_pence;
    }
  }

  return minPrices;
}

/**
 * Builds the 7 core collection cards from `navigationCategories`, enriched
 * with live category counts, section starting prices, and hybrid photography.
 */
export function buildHomeCollectionCards(
  categories: readonly CategoryRow[],
  products: readonly PublicProductWithImage[],
  curatedImages: Partial<Record<string, string>> = CURATED_COLLECTION_IMAGES,
): HomeCollectionCard[] {
  const mainCategoryByPath = new Map<string, CategoryRow>();
  for (const category of categories) {
    if (category.page_level === "Main Category") {
      mainCategoryByPath.set(category.url_path, category);
    }
  }

  const productCountBySection = new Map<CatalogueSection, number>();
  for (const product of products) {
    productCountBySection.set(
      product.section,
      (productCountBySection.get(product.section) ?? 0) + 1,
    );
  }

  const minPrices = buildSectionMinPrices(products);

  return navigationCategories.map((navCategory) => {
    const section = resolveNavSection(navCategory.href);
    const slug = resolveCollectionSlug(navCategory.href);
    const dbCategory = mainCategoryByPath.get(navCategory.href);
    const subLinks = (navCategory.sections ?? [])
      .flatMap((sectionGroup) => sectionGroup.links)
      .slice(0, 3);

    const productCount =
      dbCategory && dbCategory.product_count > 0
        ? dbCategory.product_count
        : (productCountBySection.get(section) ?? 0);

    const { imageUrl, imageAlt } = resolveCollectionImage(
      slug,
      section,
      navCategory.name,
      products,
      curatedImages,
    );

    return {
      section,
      name: navCategory.name,
      href: navCategory.href,
      description: SECTION_DESCRIPTIONS[section],
      productCount,
      fromPricePence: minPrices[section] ?? null,
      imageUrl,
      imageAlt,
      subLinks,
    };
  });
}

function toSyntheticRelation(product: PublicProductWithImage): ProductCategoryRow {
  return {
    id: `home-${product.id}`,
    relation_code: product.product_code,
    product_id: product.id,
    category_id: product.primary_category_id,
    relation_role: "PRIMARY_CATEGORY",
    show_in_listing: true,
    launch_active: true,
    notes: null,
    created_at: product.created_at,
    updated_at: product.updated_at,
  };
}

/**
 * Selects a balanced, diverse showcase of up to `limit` available products
 * distributed round-robin across core furniture sections, preferring items with
 * uploaded photography first within each section.
 */
export function selectFeaturedHomeProducts(
  products: readonly PublicProductWithImage[],
  limit = 8,
): CategoryProductListItem[] {
  const available = products.filter(
    (product) => product.availability === "available",
  );
  const sourcePool = available.length > 0 ? available : products;
  if (!sourcePool.length || limit <= 0) return [];

  const buckets = new Map<CatalogueSection, PublicProductWithImage[]>();
  for (const section of SECTION_ORDER) {
    buckets.set(section, []);
  }

  for (const product of sourcePool) {
    const bucket = buckets.get(product.section);
    if (bucket) {
      bucket.push(product);
    }
  }

  for (const bucket of buckets.values()) {
    bucket.sort((a, b) => {
      const aHasImage = a.primaryImageUrl ? 1 : 0;
      const bHasImage = b.primaryImageUrl ? 1 : 0;
      if (aHasImage !== bHasImage) return bHasImage - aHasImage;
      if (a.cod_eligible !== b.cod_eligible) return a.cod_eligible ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  const selected: PublicProductWithImage[] = [];
  const cursors = new Map<CatalogueSection, number>();

  while (selected.length < limit) {
    let addedInRound = false;
    for (const section of SECTION_ORDER) {
      if (selected.length >= limit) break;
      const bucket = buckets.get(section) ?? [];
      const cursor = cursors.get(section) ?? 0;
      if (cursor < bucket.length) {
        selected.push(bucket[cursor]);
        cursors.set(section, cursor + 1);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  return selected.map((product) => ({
    relation: toSyntheticRelation(product),
    product,
    primaryImageUrl: product.primaryImageUrl,
    primaryImageAlt: product.primaryImageAlt,
  }));
}
