import Image from "next/image";
import Link from "next/link";

import { CategorySilhouette } from "@/components/catalogue/category-silhouette";
import { WishlistToggleButton } from "@/components/wishlist/wishlist-toggle-button";
import type { CategoryProductListItem } from "@/lib/catalogue/types";
import {
  type CategoryFilterState,
  buildProductCarryOverHref,
  formatPrice,
  resolveCardPrice,
} from "@/lib/catalogue/filtering";

interface ProductCardProps {
  readonly item: CategoryProductListItem;
  readonly activeFilters?: CategoryFilterState;
}

export function ProductCard({ item, activeFilters }: ProductCardProps) {
  const { product, primaryImageUrl, primaryImageAlt } = item;
  const cardPrice = resolveCardPrice(item, activeFilters);
  const href = buildProductCarryOverHref(product.canonical_path, activeFilters);

  return (
    <li className="relative flex h-full flex-col">
      <Link
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-[#D5CEC2] bg-white shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-[#192721] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5E35]"
        href={href}
      >
        {/* Visual Aspect Ratio Container */}
        <div
          role={primaryImageUrl ? undefined : "img"}
          aria-label={primaryImageUrl ? undefined : `Visual depiction for ${product.name}`}
          className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-t-xl bg-gradient-to-br from-[#EDE6D8] via-[#E4DDD0] to-[#D6CEBF]"
        >
          {primaryImageUrl ? (
            <Image
              src={primaryImageUrl}
              alt={primaryImageAlt || product.name}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <>
              {/* Ambient lighting highlight */}
              <div className="absolute inset-x-[15%] bottom-[12%] h-[32%] rounded-[50%_50%_20%_20%] bg-white/45 blur-md transition-all duration-500 group-hover:scale-110 group-hover:bg-white/60" />

              {/* Tactile Furniture Silhouette */}
              <div className="relative z-1 flex flex-col items-center justify-center p-3 text-center transition-transform duration-500 group-hover:scale-105">
                <CategorySilhouette
                  section={product.section}
                  className="h-14 w-14 sm:h-16 sm:w-16 text-[#192721]/70 transition-colors duration-300 group-hover:text-[#141F1A]"
                />
                <span className="mt-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.2em] text-[#724B2A]">
                  Baileys Handcrafted
                </span>
              </div>
            </>
          )}

          {/* Badges Overlay */}
          <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap gap-1 sm:top-3 sm:left-3">
            {product.cod_eligible ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#2B4336] px-2 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-medium tracking-wide text-white shadow-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                COD Available
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-[#8C5E35] px-2 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-medium tracking-wide text-white shadow-xs">
                Made to Order
              </span>
            )}
            {product.availability === "out_of_stock" ? (
              <span className="inline-flex items-center rounded-full bg-neutral-900/80 px-2 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-medium tracking-wide text-white backdrop-blur-xs">
                Out of Stock
              </span>
            ) : null}
          </div>
        </div>

        {/* Card Body */}
        <div className="flex flex-1 flex-col p-3.5 sm:p-5">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#9A7B3E]">
            {product.subcategory_collection}
          </p>
          <h3 className="mt-1 font-serif text-sm sm:text-base font-semibold text-[#141F1A] transition-colors duration-200 group-hover:text-[#724B2A] line-clamp-2">
            {product.name}
          </h3>
          {product.short_description ? (
            <p className="mt-2 text-xs text-[#3D3832] line-clamp-2 leading-relaxed hidden sm:block">
              {product.short_description}
            </p>
          ) : null}

          {/* Pricing and Action */}
          <div className="mt-auto pt-3 sm:pt-4 flex flex-col gap-2.5 border-t border-[#D5CEC2]/80">
            <div>
              {cardPrice.isExact ? (
                <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#8C5E35]">
                  {cardPrice.label} Price
                </span>
              ) : (
                <span className="block text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[#5C5751]">
                  From
                </span>
              )}
              <span className="text-base sm:text-lg font-bold text-[#141F1A]">
                {formatPrice(cardPrice.pricePence)}
              </span>
            </div>
            <span className="inline-flex items-center justify-center gap-1 rounded-full border border-[#192721] px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-[#141F1A] transition-all duration-200 group-hover:bg-[#192721] group-hover:text-[#FAF7F2]">
              <span>View Options</span>
              <svg
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </span>
          </div>
        </div>
      </Link>
      <div className="absolute top-2.5 right-2.5 z-20 sm:top-3 sm:right-3">
        <WishlistToggleButton
          item={{
            slug: product.slug,
            name: product.name,
            price: cardPrice.pricePence,
            categoryPath: product.canonical_path,
            section: product.section,
            ...(primaryImageUrl ? { image: primaryImageUrl } : {}),
          }}
          variant="card-overlay"
        />
      </div>
    </li>
  );
}
