import Link from "next/link";

import { ProductCard } from "@/components/catalogue/product-card";
import { Container } from "@/components/ui/container";
import type { CategoryProductListItem } from "@/lib/catalogue/types";

type HomeFeaturedSectionProps = Readonly<{
  items: readonly CategoryProductListItem[];
}>;

export function HomeFeaturedSection({ items }: HomeFeaturedSectionProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="home-featured-heading"
      className="bg-[#FAF7F2] py-14 sm:py-18 lg:py-20"
    >
      <Container>
        <div className="flex flex-col gap-4 border-b border-[#D8D0C2] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7B3E]">
              Handpicked Highlights
            </p>
            <h2
              id="home-featured-heading"
              className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[#141F1A] sm:text-4xl"
            >
              Featured Pieces
            </h2>
            <p className="mt-2 max-w-xl text-xs sm:text-sm leading-relaxed text-[#3D3832]">
              Configure sizes, fabrics, and optional room assembly with
              transparent GBP pricing and Cash on Delivery options.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-semibold">
            <Link
              href="/beds/"
              className="text-[#3D3832] transition-colors hover:text-[#141F1A] hover:underline"
            >
              Beds
            </Link>
            <span aria-hidden="true" className="text-[#C8C0B2]">
              /
            </span>
            <Link
              href="/sofas/"
              className="text-[#3D3832] transition-colors hover:text-[#141F1A] hover:underline"
            >
              Sofas
            </Link>
            <Link
              href="/search/"
              className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-[#192721] px-5 py-2 text-xs sm:text-sm font-semibold text-[#FAF7F2] shadow-xs transition-colors hover:bg-[#243830]"
            >
              <span>View All</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        <ul className="mt-8 sm:mt-10 grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4 lg:gap-6">
          {items.map((item) => (
            <ProductCard key={item.product.id} item={item} />
          ))}
        </ul>
      </Container>
    </section>
  );
}
