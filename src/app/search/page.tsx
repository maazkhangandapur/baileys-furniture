import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/catalogue/breadcrumbs";
import { ProductCard } from "@/components/catalogue/product-card";
import { Container } from "@/components/ui/container";
import { searchCatalogueProducts } from "@/lib/catalogue/search";
import type {
  CategoryProductListItem,
  PublicProductWithImage,
} from "@/lib/catalogue/types";

interface SearchPageProps {
  searchParams: Promise<{ q?: string }>;
}

export async function generateMetadata({
  searchParams,
}: SearchPageProps): Promise<Metadata> {
  const { q } = await searchParams;
  const trimmed = q?.trim();

  return {
    title: trimmed
      ? `Search results for "${trimmed}" | Baileys Furniture`
      : "Search Catalogue | Baileys Furniture",
    description:
      "Search our handcrafted British beds, mattresses, wardrobes, and living furniture.",
    robots: { index: false, follow: true },
  };
}

export const instant = false;

const popularCategories = [
  {
    name: "Beds",
    href: "/beds/",
    description: "Divans, ottomans, luxury & wooden bed frames",
  },
  {
    name: "Mattresses",
    href: "/mattresses/",
    description: "Pocket sprung, memory foam & orthopaedic",
  },
  {
    name: "Wardrobes",
    href: "/wardrobes/",
    description: "Mirrored sliding doors & full bedroom sets",
  },
  {
    name: "Sofas",
    href: "/sofas/",
    description: "Handcrafted fabric sofas & corner sofa suites",
  },
] as const;

function toSearchCardItem(
  product: PublicProductWithImage,
): CategoryProductListItem {
  return {
    product,
    primaryImageUrl: product.primaryImageUrl,
    primaryImageAlt: product.primaryImageAlt,
    relation: {
      id: `search-${product.id}`,
      relation_code: product.product_code,
      product_id: product.id,
      category_id: product.primary_category_id,
      relation_role: "PRIMARY_CATEGORY",
      show_in_listing: true,
      launch_active: true,
      notes: null,
      created_at: product.created_at,
      updated_at: product.updated_at,
    },
  };
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  const results = query ? await searchCatalogueProducts(query) : [];
  const resultItems = results.map(toSearchCardItem);

  return (
    <main className="min-h-screen bg-[#FAF7F2]">
      {/* British Heritage Green Search Banner */}
      <header className="border-b border-[#C8A45D]/35 bg-[#192721] py-10 text-[#FAF7F2] sm:py-12">
        <Container>
          <div className="mb-5">
            <Breadcrumbs
              items={[{ href: "/", label: "Home" }, { label: "Search" }]}
              variant="dark"
            />
          </div>

          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
              British Crafted Living
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl">
              {query ? `Search Results for “${query}”` : "Search Catalogue"}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#DCD6CA] sm:text-base">
              {query
                ? `Showing results for “${query}” across our handcrafted furniture collections.`
                : "Search our complete collection of handcrafted British beds, mattresses, wardrobes, and living furniture."}
            </p>

            {/* Inline Search Input Bar */}
            <form
              action="/search/"
              method="GET"
              className="relative mt-6 flex w-full max-w-2xl items-center"
              role="search"
            >
              <input
                type="search"
                name="q"
                defaultValue={query}
                placeholder="Search handcrafted beds, sofas, mattresses, wardrobes..."
                className="w-full rounded-2xl border border-[#D5CEC2] bg-white px-5 py-3.5 pr-28 text-sm text-[#141F1A] placeholder:text-[#5C5751] shadow-sm outline-none transition focus:border-[#C8A45D] focus:ring-2 focus:ring-[#C8A45D]/30"
              />
              <button
                type="submit"
                className="absolute right-2.5 rounded-xl bg-[#192721] px-5 py-2 text-xs font-semibold text-[#FAF7F2] shadow-xs transition hover:bg-[#243830]"
              >
                Search
              </button>
            </form>
          </div>
        </Container>
      </header>

      {/* Results Section */}
      <section aria-labelledby="search-results-heading" className="py-10 sm:py-12">
        <Container>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D5CEC2] pb-4">
            <h2
              id="search-results-heading"
              className="font-serif text-xl sm:text-2xl font-bold text-[#141F1A]"
            >
              {query ? "Matching Products" : "Browse Collections"}
            </h2>
            {query ? (
              <span className="inline-flex items-center rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3.5 py-1 text-xs font-semibold text-[#141F1A]">
                {resultItems.length}{" "}
                {resultItems.length === 1 ? "Product" : "Products"} found
              </span>
            ) : null}
          </div>

          {resultItems.length > 0 ? (
            <ul className="mt-8 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 sm:gap-6">
              {resultItems.map((item) => (
                <ProductCard key={item.product.id} item={item} />
              ))}
            </ul>
          ) : (
            /* Clean Empty State */
            <div className="mt-8 rounded-3xl border border-[#D5CEC2] bg-white p-8 sm:p-12 text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#D5CEC2] bg-[#EFEAE0] text-[#9A7B3E]">
                <svg
                  className="h-8 w-8"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>

              <h3 className="font-serif text-2xl font-bold text-[#141F1A]">
                {query ? `No Products Found for “${query}”` : "Begin Your Search"}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#3D3832]">
                {query
                  ? "We couldn't find any products matching your search. Please check for spelling errors, try broader keywords, or browse our main furniture categories below."
                  : "Enter keywords in the search bar above or choose from our primary furniture collections below."}
              </p>

              {/* Popular Categories Grid */}
              <div className="mt-10 border-t border-[#D5CEC2] pt-8">
                <p className="text-xs font-bold uppercase tracking-wider text-[#9A7B3E]">
                  Explore Our Main Collections
                </p>
                <div className="mt-5 grid grid-cols-2 gap-3 text-left sm:grid-cols-4 sm:gap-4">
                  {popularCategories.map((cat) => (
                    <Link
                      key={cat.href}
                      href={cat.href}
                      className="group flex flex-col justify-between rounded-2xl border border-[#D5CEC2] bg-[#EFEAE0]/70 p-4 transition-all hover:border-[#192721] hover:bg-white hover:shadow-sm"
                    >
                      <div>
                        <p className="font-serif text-base font-semibold text-[#141F1A] group-hover:text-[#9A7B3E]">
                          {cat.name}
                        </p>
                        <p className="mt-1 text-xs text-[#3D3832] line-clamp-2">
                          {cat.description}
                        </p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#192721] transition group-hover:translate-x-0.5 group-hover:text-[#9A7B3E]">
                        View Range &rarr;
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Container>
      </section>
    </main>
  );
}
