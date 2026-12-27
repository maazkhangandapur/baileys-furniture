import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import {
  Breadcrumbs,
  buildCategoryBreadcrumbs,
} from "@/components/catalogue/breadcrumbs";
import { CategorySortBar } from "@/components/catalogue/category-sort-bar";
import { CategoryPagination } from "@/components/catalogue/category-pagination";
import {
  ActiveFilterChips,
  CategoryFilterSidebar,
} from "@/components/catalogue/category-filter-sidebar";
import { ProductCard } from "@/components/catalogue/product-card";
import { Container } from "@/components/ui/container";
import {
  computeCategoryFacets,
  filterCategoryProducts,
  paginateCategoryProducts,
  parseCategoryFilters,
  parseCategoryPage,
} from "@/lib/catalogue/filtering";
import {
  getPublicCategories,
  getPublicCategoryProductsByPath,
  getPublicCategoryRoutes,
} from "@/lib/catalogue/repository";
import {
  categoryPathToSegments,
  categorySegmentsToPath,
} from "@/lib/catalogue/route-paths";
import { parseCategorySort, sortCategoryProducts } from "@/lib/catalogue/sorting";
import { categoryMetadata } from "@/lib/seo/catalogue-metadata";
import {
  buildBreadcrumbJsonLd,
  resolveSiteUrl,
  serializeJsonLd,
} from "@/lib/seo/json-ld";

type CategoryPageProps = Readonly<{
  params: Promise<{ categoryPath: string[] }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}>;

// This database-backed dynamic route resolves category listings from params
// and is allowed to block while its cached catalogue data resolves.
export const instant = false;

const getCategoryPageData = cache(async (urlPath: string) => {
  const [listing, categories] = await Promise.all([
    getPublicCategoryProductsByPath(urlPath),
    getPublicCategories(),
  ]);

  if (!listing || listing.category.url_path !== urlPath) return null;

  return {
    ...listing,
    breadcrumbs: buildCategoryBreadcrumbs(listing.category, categories),
  };
});

export async function generateStaticParams() {
  const routes = await getPublicCategoryRoutes();
  const samples = [
    routes.find((route) => route.url_path.split("/").filter(Boolean).length === 1),
    routes.find((route) => route.url_path.split("/").filter(Boolean).length > 1),
  ].filter((route): route is NonNullable<typeof route> => Boolean(route));

  return samples.flatMap((route) => {
    const categoryPath = categoryPathToSegments(route.url_path);
    return categoryPath ? [{ categoryPath }] : [];
  });
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { categoryPath } = await params;
  const urlPath = categorySegmentsToPath(categoryPath);
  if (!urlPath) notFound();

  const data = await getCategoryPageData(urlPath);
  if (!data) notFound();
  return categoryMetadata(data.category);
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { categoryPath } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const currentSort = parseCategorySort(resolvedSearchParams?.sort);
  const activeFilters = parseCategoryFilters(resolvedSearchParams);
  const requestedPage = parseCategoryPage(resolvedSearchParams);
  const urlPath = categorySegmentsToPath(categoryPath);
  if (!urlPath) notFound();

  const data = await getCategoryPageData(urlPath);
  if (!data) notFound();

  const { category, items, breadcrumbs } = data;
  const facets = computeCategoryFacets(items);
  const filteredItems = filterCategoryProducts(items, activeFilters);
  const sortedItems = sortCategoryProducts(filteredItems, currentSort);
  const paginated = paginateCategoryProducts(sortedItems, requestedPage);

  const siteUrl = resolveSiteUrl();
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    breadcrumbs.map((crumb) => ({
      name: crumb.label,
      path: crumb.href || category.url_path,
    })),
    siteUrl,
  );

  return (
    <article className="relative min-h-screen overflow-x-clip bg-[#FAF7F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(breadcrumbJsonLd),
        }}
      />
      {/* Top British Heritage Green Atmospheric Fade Canopy */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-44 sm:h-56 bg-gradient-to-b from-[#192721]/10 via-[#192721]/[0.03] to-transparent"
        aria-hidden="true"
      />

      {/* Atmospheric Top-Right Radial Spotlight Glow (Deep British Heritage Green) */}
      <div
        className="pointer-events-none absolute top-0 right-0 h-[300px] sm:h-[380px] w-[400px] sm:w-[580px] overflow-hidden blur-lg sm:blur-xl"
        style={{
          background:
            "radial-gradient(ellipse at top right, rgba(25, 39, 33, 0.42) 0%, rgba(25, 39, 33, 0.22) 22%, rgba(25, 39, 33, 0.08) 45%, transparent 70%)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 py-5 sm:py-8">
        <Container>
          <Breadcrumbs items={breadcrumbs} />

          {/* Category Header */}
          <header className="mt-4 sm:mt-5 max-w-4xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9A7B3E]">
              {category.section}
            </p>
            <h1 className="mt-1.5 font-serif text-2xl font-bold tracking-tight text-[#141F1A] sm:text-3xl lg:text-4xl">
              {category.h1 || category.label}
            </h1>
            {category.intro_copy ? (
              <p className="mt-2.5 whitespace-pre-line text-xs sm:text-sm leading-relaxed text-[#3D3832]">
                {category.intro_copy}
              </p>
            ) : null}
          </header>

          {/* Products Section */}
          <section aria-labelledby="category-products" className="mt-6 sm:mt-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D5CEC2] pb-3 sm:pb-3.5">
              <h2 id="category-products" className="font-serif text-lg sm:text-xl font-bold text-[#141F1A]">
                Products
              </h2>
              <span className="inline-flex items-center rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3.5 py-1 text-xs font-semibold text-[#141F1A]">
                {sortedItems.length} {sortedItems.length === 1 ? "Product" : "Products"}
              </span>
            </div>

            {/* 2-Column Responsive Layout: Filter Sidebar (desktop sticky / mobile drawer) + Main Content */}
            <div className="mt-5 items-start lg:grid lg:grid-cols-[260px_1fr] lg:gap-8">
              {/* Left Column: Filter Sidebar */}
              <CategoryFilterSidebar
                facets={facets}
                activeFilters={activeFilters}
                totalMatches={sortedItems.length}
              />

              {/* Right Column: Sort Bar, Active Chips, Product Grid or Empty State */}
              <div className="min-w-0">
                <CategorySortBar
                  currentSort={currentSort}
                  totalCount={sortedItems.length}
                  startIndex={paginated.startIndex}
                  endIndex={paginated.endIndex}
                />

                <ActiveFilterChips
                  activeFilters={activeFilters}
                  facets={facets}
                />

                {sortedItems.length > 0 ? (
                  <>
                    <ul className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 sm:gap-6">
                      {paginated.items.map((item) => (
                        <ProductCard
                          key={item.product.id}
                          item={item}
                          activeFilters={activeFilters}
                        />
                      ))}
                    </ul>

                    <CategoryPagination
                      pathname={category.url_path}
                      currentPage={paginated.currentPage}
                      totalPages={paginated.totalPages}
                      totalItems={paginated.totalItems}
                      startIndex={paginated.startIndex}
                      endIndex={paginated.endIndex}
                      activeFilters={activeFilters}
                      currentSort={currentSort}
                    />
                  </>
                ) : (
                  <div className="mt-8 rounded-3xl border border-dashed border-[#D5CEC2] bg-white p-8 sm:p-12 text-center shadow-sm">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#D5CEC2] bg-[#EFEAE0] text-[#9A7B3E]">
                      <svg
                        className="h-6 w-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                        />
                      </svg>
                    </div>
                    <h3 className="mt-4 font-serif text-lg font-bold text-[#141F1A]">
                      No products match your selected filters
                    </h3>
                    <p className="mt-2 mx-auto max-w-md text-xs sm:text-sm text-[#3D3832]">
                      Try removing some filters or resetting your selection to browse all handcrafted pieces in this collection.
                    </p>
                    <div className="mt-6">
                      <Link
                        href={category.url_path}
                        className="inline-flex items-center rounded-xl bg-[#192721] px-5 py-2.5 text-xs font-semibold text-[#FAF7F2] shadow-2xs transition-colors hover:bg-[#243830]"
                      >
                        Reset All Filters
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </Container>
      </div>

      {/* Alternating Warm Stone About Category Band */}
      {category.below_grid_copy ? (
        <section className="relative z-10 mt-6 border-t border-[#D8D0C2] bg-[#EFEAE0] py-12 sm:py-16">
          <Container>
            <div className="max-w-4xl rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm sm:p-10">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9A7B3E]">
                Collection Guide
              </p>
              <h2 className="mt-1.5 font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#141F1A]">
                About {category.label}
              </h2>
              <div className="mt-3.5 h-0.5 w-12 bg-[#C8A45D]" />
              <p className="mt-4 whitespace-pre-line text-sm sm:text-base leading-relaxed text-[#3D3832]">
                {category.below_grid_copy}
              </p>
            </div>
          </Container>
        </section>
      ) : null}
    </article>
  );
}
