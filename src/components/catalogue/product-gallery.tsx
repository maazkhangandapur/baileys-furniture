"use client";

import Image from "next/image";
import { useCallback, useMemo, type KeyboardEvent } from "react";

import { CategorySilhouette } from "@/components/catalogue/category-silhouette";
import { WishlistToggleButton } from "@/components/wishlist/wishlist-toggle-button";
import { filterGalleryImagesForOptionValues } from "@/lib/catalogue/gallery-sync";
import type { ProductGalleryImage } from "@/lib/catalogue/types";
import type { WishlistItem } from "@/lib/wishlist/model";
import type { CatalogueSection, ProductAvailability } from "@/types/database";

type ProductGalleryProps = Readonly<{
  productName: string;
  section: CatalogueSection;
  images: readonly ProductGalleryImage[];
  activeOptionValueIds?: readonly string[];
  codEligible: boolean;
  availability: ProductAvailability;
  wishlistItem: WishlistItem;
  activeImageId: string | null;
  onSelectImageId: (imageId: string) => void;
}>;

export function ProductGallery({
  productName,
  section,
  images,
  activeOptionValueIds = [],
  codEligible,
  availability,
  wishlistItem,
  activeImageId,
  onSelectImageId,
}: ProductGalleryProps) {
  const visibleImages = useMemo(
    () => filterGalleryImagesForOptionValues(images, activeOptionValueIds),
    [images, activeOptionValueIds],
  );

  const activeIndex =
    visibleImages.length > 0
      ? Math.max(
          0,
          visibleImages.findIndex((img) => img.id === activeImageId),
        )
      : -1;
  const activeImage = activeIndex >= 0 ? visibleImages[activeIndex] : null;
  const hasMultiple = visibleImages.length > 1;

  const stepImage = useCallback(
    (delta: -1 | 1) => {
      if (visibleImages.length <= 1) return;
      const baseIndex = activeIndex >= 0 ? activeIndex : 0;
      const nextIndex =
        (baseIndex + delta + visibleImages.length) % visibleImages.length;
      const nextImage = visibleImages[nextIndex];
      if (nextImage) {
        onSelectImageId(nextImage.id);
      }
    },
    [activeIndex, onSelectImageId, visibleImages],
  );

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!hasMultiple) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepImage(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stepImage(1);
    }
  }

  return (
    <div className="lg:col-span-7 lg:sticky lg:top-28 h-fit space-y-4">
      {/* Main Aspect Ratio Image Frame */}
      <div
        role={activeImage ? "region" : "img"}
        aria-roledescription={hasMultiple ? "carousel" : undefined}
        aria-label={
          activeImage
            ? `${productName} gallery`
            : `Visual depiction for ${productName}`
        }
        tabIndex={hasMultiple ? 0 : undefined}
        onKeyDown={handleKeyDown}
        className="group relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-[#EAE3D6] bg-gradient-to-br from-[#F5EFE3] via-[#E8E0D3] to-[#D8CEC0] shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5E35]"
      >
        {activeImage ? (
          <Image
            src={activeImage.publicUrl}
            alt={activeImage.altText || productName}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 58vw"
            className="object-cover transition-opacity duration-300"
          />
        ) : (
          <>
            {/* Ambient Light Reflector */}
            <div className="absolute inset-x-[15%] bottom-[12%] h-[32%] rounded-[50%_50%_20%_20%] bg-white/45 blur-md" />

            {/* Tactile Category Vector Silhouette */}
            <div className="relative z-1 flex flex-col items-center justify-center p-6 text-center">
              <CategorySilhouette
                section={section}
                className="h-20 w-20 sm:h-24 sm:w-24 text-[#724B2A]/40 transition-colors duration-300"
              />
              <span className="mt-3 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-[#8C5E35]/75">
                Baileys Handcrafted
              </span>
              <span className="mt-1 font-serif text-sm sm:text-base font-semibold text-[#1A1816]/80">
                {productName}
              </span>
            </div>
          </>
        )}

        {/* Trust Badges Overlay */}
        <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-2">
          {codEligible ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2B4336] px-3 py-1 text-xs font-medium text-white shadow-sm">
              <span className="size-1.5 rounded-full bg-emerald-300 animate-pulse" />
              Cash on Delivery Available
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-[#8C5E35] px-3 py-1 text-xs font-medium text-white shadow-sm">
              Made to Order
            </span>
          )}
          {availability === "out_of_stock" ? (
            <span className="inline-flex items-center rounded-full bg-neutral-900/80 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs">
              Currently Unavailable
            </span>
          ) : null}
        </div>

        {/* Wishlist Overlay Button */}
        <div className="absolute top-3 right-3 z-10">
          <WishlistToggleButton item={wishlistItem} variant="card-overlay" />
        </div>

        {/* Carousel Prev / Next Controls + Counter */}
        {hasMultiple ? (
          <>
            <button
              type="button"
              onClick={() => stepImage(-1)}
              aria-label="Previous product photo"
              className="absolute left-3 top-1/2 z-10 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/60 bg-white/85 text-[#1A1816] shadow-sm backdrop-blur-xs transition hover:bg-white focus-visible:outline-2 focus-visible:outline-[#8C5E35]"
            >
              <svg
                className="size-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => stepImage(1)}
              aria-label="Next product photo"
              className="absolute right-3 top-1/2 z-10 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/60 bg-white/85 text-[#1A1816] shadow-sm backdrop-blur-xs transition hover:bg-white focus-visible:outline-2 focus-visible:outline-[#8C5E35]"
            >
              <svg
                className="size-4"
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
            </button>
            <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
              {activeIndex + 1} / {visibleImages.length}
            </div>
          </>
        ) : null}
      </div>

      {/* Clickable Thumbnail Strip (only shown when multiple visible images exist) */}
      {hasMultiple ? (
        <div
          className="mt-4 grid grid-cols-4 sm:grid-cols-5 gap-2.5"
          role="group"
          aria-label="Product photo thumbnails"
        >
          {visibleImages.map((img, index) => {
            const isSelected = img.id === activeImage?.id;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => onSelectImageId(img.id)}
                aria-pressed={isSelected}
                aria-label={
                  img.altText || `${productName} image ${index + 1}`
                }
                className={`relative aspect-[4/3] overflow-hidden rounded-xl bg-white transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5E35] ${
                  isSelected
                    ? "border-2 border-[#8C5E35] ring-2 ring-[#8C5E35]/20 shadow-xs"
                    : "border border-[#EAE3D6] opacity-80 hover:opacity-100 hover:border-[#8C5E35]/60"
                }`}
              >
                <Image
                  src={img.publicUrl}
                  alt={img.altText || `${productName} thumbnail ${index + 1}`}
                  fill
                  sizes="140px"
                  className="object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
