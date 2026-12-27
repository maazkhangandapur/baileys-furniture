"use client";

import { Suspense, useCallback, useMemo, useRef, useState } from "react";

import {
  filterGalleryImagesForOptionValues,
  findGalleryImageForOptionValues,
} from "@/lib/catalogue/gallery-sync";
import type { ProductGalleryImage } from "@/lib/catalogue/types";
import type {
  ProductConfigurationModel,
  ProductPricingResult,
} from "@/lib/pricing/engine";
import type { CatalogueSection, ProductAvailability } from "@/types/database";
import {
  ProductConfigurator,
  ProductConfiguratorSkeleton,
} from "./product-configurator";
import { ProductGallery } from "./product-gallery";

type ProductDetailInteractiveProps = Readonly<{
  productName: string;
  section: CatalogueSection;
  availability: ProductAvailability;
  codEligible: boolean;
  fromPricePence: number;
  slug: string;
  canonicalPath: string;
  subcategory: string;
  h1: string;
  shortDescription: string;
  images: readonly ProductGalleryImage[];
  primaryImageUrl: string | null;
  configuration: ProductConfigurationModel;
  initialQuote: ProductPricingResult | null;
}>;

export function ProductDetailInteractive({
  productName,
  section,
  availability,
  codEligible,
  fromPricePence,
  slug,
  canonicalPath,
  subcategory,
  h1,
  shortDescription,
  images,
  primaryImageUrl,
  configuration,
  initialQuote,
}: ProductDetailInteractiveProps) {
  const defaultPrimaryId = useMemo(
    () =>
      (images.find((img) => img.isPrimary) ?? images[0] ?? null)?.id ?? null,
    [images],
  );

  const [activeOptionValueIds, setActiveOptionValueIds] = useState<
    readonly string[]
  >([]);
  const [activeImageId, setActiveImageId] = useState<string | null>(
    defaultPrimaryId,
  );
  const lastMatchedImageIdRef = useRef<string | null>(null);

  const handleSelectionsChange = useCallback(
    (
      selectedOptionValueIds: readonly string[],
      meta: { isInitial: boolean; isCarriedOver: boolean },
    ) => {
      setActiveOptionValueIds(selectedOptionValueIds);
      if (!images.length) return;

      const filteredImages = filterGalleryImagesForOptionValues(
        images,
        selectedOptionValueIds,
      );
      const matched = findGalleryImageForOptionValues(
        filteredImages,
        selectedOptionValueIds,
      );
      const nextMatchedId = matched?.id ?? null;

      if (meta.isInitial) {
        lastMatchedImageIdRef.current = nextMatchedId;
        if (nextMatchedId) {
          setActiveImageId(nextMatchedId);
          return;
        }
        const primaryStillVisible = filteredImages.some(
          (img) => img.id === defaultPrimaryId,
        );
        if (!primaryStillVisible) {
          setActiveImageId(filteredImages[0]?.id ?? null);
        }
        return;
      }

      if (nextMatchedId !== lastMatchedImageIdRef.current) {
        lastMatchedImageIdRef.current = nextMatchedId;
        setActiveImageId(nextMatchedId ?? filteredImages[0]?.id ?? null);
        return;
      }

      setActiveImageId((prevId) => {
        if (prevId && filteredImages.some((img) => img.id === prevId)) {
          return prevId;
        }
        return nextMatchedId ?? filteredImages[0]?.id ?? null;
      });
    },
    [defaultPrimaryId, images],
  );

  return (
    <section className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start mt-8 pb-16 lg:pb-24 border-b border-[#EAE3D6]/70">
      <ProductGallery
        productName={productName}
        section={section}
        images={images}
        activeOptionValueIds={activeOptionValueIds}
        codEligible={codEligible}
        availability={availability}
        wishlistItem={{
          slug,
          name: productName,
          price: fromPricePence,
          categoryPath: canonicalPath,
          section,
          ...(primaryImageUrl ? { image: primaryImageUrl } : {}),
        }}
        activeImageId={activeImageId}
        onSelectImageId={setActiveImageId}
      />

      <div className="min-w-0 lg:col-span-5">
        <Suspense fallback={<ProductConfiguratorSkeleton />}>
          <ProductConfigurator
            configuration={configuration}
            initialQuote={initialQuote}
            canonicalPath={canonicalPath}
            subcategory={subcategory}
            h1={h1}
            shortDescription={shortDescription}
            codEligible={codEligible}
            slug={slug}
            section={section}
            images={images}
            primaryImageUrl={primaryImageUrl}
            onSelectionsChange={handleSelectionsChange}
          />
        </Suspense>
      </div>
    </section>
  );
}
