import Image from "next/image";
import Link from "next/link";

import { CategorySilhouette } from "@/components/catalogue/category-silhouette";
import { Container } from "@/components/ui/container";
import { formatPrice } from "@/lib/catalogue/filtering";
import type { HomeCollectionCard } from "@/lib/home/merchandising";

type HomeCollectionsSectionProps = Readonly<{
  collections: readonly HomeCollectionCard[];
}>;

export function HomeCollectionsSection({
  collections,
}: HomeCollectionsSectionProps) {
  return (
    <section
      id="collections"
      aria-labelledby="home-collections-heading"
      className="border-b border-[#D8D0C2] bg-[#EFEAE0] py-14 sm:py-18 lg:py-20"
    >
      <Container>
        <div className="flex flex-col gap-4 border-b border-[#D8D0C2] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7B3E]">
              Curated British Living
            </p>
            <h2
              id="home-collections-heading"
              className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[#141F1A] sm:text-4xl"
            >
              Shop by Collection
            </h2>
            <p className="mt-2 max-w-xl text-xs sm:text-sm leading-relaxed text-[#3D3832]">
              Explore handcrafted beds, pocket sprung mattresses, curated sofas,
              and fitted wardrobes tailored for UK homes.
            </p>
          </div>

          <Link
            href="/search/"
            className="inline-flex shrink-0 items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#141F1A] transition-colors hover:text-[#724B2A] hover:underline"
          >
            <span>View All Ranges</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className="mt-7 sm:mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {collections.map((collection) => (
            <div
              key={collection.href}
              className="group flex h-full flex-col overflow-hidden rounded-3xl border border-[#D5CEC2] bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#192721] hover:shadow-md"
            >
              <div className="p-2.5 pb-0">
                <Link
                  href={collection.href}
                  className="relative block aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#D5CEC2]/80 bg-[#E4DDD0] focus:outline-none"
                  aria-label={`Browse ${collection.name} collection`}
                >
                  {collection.imageUrl ? (
                    <Image
                      src={collection.imageUrl}
                      alt={
                        collection.imageAlt ||
                        `${collection.name} furniture collection`
                      }
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4">
                      <CategorySilhouette
                        section={collection.section}
                        className="h-11 w-11 sm:h-12 sm:w-12 text-[#192721]/80 transition-transform duration-300 group-hover:scale-105 group-hover:text-[#141F1A]"
                      />
                      <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6A5A42]">
                        {collection.name}
                      </span>
                    </div>
                  )}
                </Link>
              </div>

              <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                <div>
                  {(collection.productCount > 0 || collection.fromPricePence) ? (
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                      {collection.productCount > 0 ? (
                        <span className="inline-block rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-2 py-0.5 text-[10px] font-semibold text-[#3D3832]">
                          {collection.productCount}{" "}
                          {collection.productCount === 1 ? "Piece" : "Pieces"}
                        </span>
                      ) : (
                        <span />
                      )}
                      {collection.fromPricePence ? (
                        <span className="text-[11px] font-bold text-[#141F1A]">
                          From {formatPrice(collection.fromPricePence)}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <h3 className="font-serif text-lg sm:text-[19px] font-semibold leading-snug text-[#141F1A] transition-colors group-hover:text-[#724B2A]">
                    <Link href={collection.href} className="focus:outline-none">
                      {collection.name}
                    </Link>
                  </h3>

                  <p className="mt-1 text-xs leading-relaxed text-[#3D3832] line-clamp-2">
                    {collection.description}
                  </p>

                  {collection.subLinks.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {collection.subLinks.slice(0, 3).map((subLink) => (
                        <Link
                          key={subLink.href}
                          href={subLink.href}
                          className="rounded-full border border-[#D5CEC2] bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-medium text-[#2C2926] transition-colors hover:border-[#192721] hover:bg-[#192721] hover:text-[#FAF7F2]"
                        >
                          {subLink.name}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="mt-3.5 border-t border-[#D5CEC2]/80 pt-2.5">
                  <Link
                    href={collection.href}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#724B2A] transition-colors hover:text-[#141F1A]"
                  >
                    <span>Explore {collection.name}</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          ))}

          {/* 8th Balancing Tile: Direct Search & Custom Sizes */}
          <div className="flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-[#253930] bg-[#192721] p-5 text-[#FAF7F2] shadow-sm">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
                Full UK Catalogue
              </p>
              <h3 className="mt-2.5 font-serif text-xl sm:text-2xl font-semibold text-white">
                Looking for a Specific Size or Finish?
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#DCD6CA]">
                Filter by UK bed size, upholstery colour, or Cash on Delivery
                eligibility across every handcrafted range.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/search/"
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#C8A45D] px-4 py-2 text-xs font-semibold text-[#141F1A] transition-colors hover:bg-[#D4AF63]"
              >
                <span>Search Catalogue</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/track-order/"
                className="inline-flex items-center justify-center rounded-full border border-[#C8A45D]/40 px-4 py-2 text-xs font-semibold text-[#FAF7F2] transition-colors hover:border-[#D4AF63] hover:bg-white/10"
              >
                Track Order
              </Link>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
