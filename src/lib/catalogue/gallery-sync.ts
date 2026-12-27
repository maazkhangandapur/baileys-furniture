import type { ProductGalleryImage } from "./types.ts";

export type RawProductImageLike = {
  id: string;
  public_url: string;
  alt_text: string;
  sort_order: number;
  is_primary: boolean;
  option_value_id: string | null;
  created_at?: string;
};

/**
 * Sorts gallery images canonically: primary first, then ascending sort_order,
 * then ascending creation timestamp.
 */
export function sortAndMapProductGalleryImages(
  rows: readonly RawProductImageLike[],
): ProductGalleryImage[] {
  const sorted = [...rows].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    const aTime = a.created_at ?? "";
    const bTime = b.created_at ?? "";
    return aTime.localeCompare(bTime);
  });

  return sorted.map((row) => ({
    id: row.id,
    publicUrl: row.public_url,
    altText: row.alt_text,
    sortOrder: row.sort_order,
    isPrimary: row.is_primary,
    optionValueId: row.option_value_id ?? null,
  }));
}

/**
 * Finds the first gallery image linked to any currently selected option value ID.
 */
export function findGalleryImageForOptionValues(
  images: readonly ProductGalleryImage[],
  selectedOptionValueIds: readonly string[],
): ProductGalleryImage | null {
  if (!images.length || !selectedOptionValueIds.length) return null;
  const selected = new Set(selectedOptionValueIds);
  return (
    images.find(
      (img) => img.optionValueId !== null && selected.has(img.optionValueId),
    ) ?? null
  );
}

/**
 * Filters gallery images for the active variant selections while preserving
 * canonical order (`isPrimary desc, sortOrder asc`) within each tier:
 * - When no option values are selected, returns `images` as-is.
 * - Ranks variant-matched images (`selected.has(img.optionValueId)`) ahead of
 *   general unlinked images (`optionValueId === null`).
 * - When any image in `images` is linked to a specific `optionValueId`,
 *   returns the filtered list directly even if empty so unrelated variant photos
 *   never leak onto an unmatched variant.
 */
export function filterGalleryImagesForOptionValues(
  images: readonly ProductGalleryImage[],
  selectedOptionValueIds: readonly string[],
): readonly ProductGalleryImage[] {
  if (!images.length || !selectedOptionValueIds.length) {
    return images;
  }

  const selected = new Set(selectedOptionValueIds);
  const variantMatched = images.filter(
    (img) => img.optionValueId !== null && selected.has(img.optionValueId),
  );
  const generalImages = images.filter((img) => img.optionValueId === null);
  const filtered = [...variantMatched, ...generalImages];

  if (filtered.length > 0) {
    return filtered;
  }

  const hasVariantLinkedImages = images.some(
    (img) => img.optionValueId !== null,
  );
  return hasVariantLinkedImages ? filtered : images;
}

/**
 * Resolves the best display image for a product configuration, preferring a
 * variant-matched photo first and falling back to the primary gallery photo.
 */
export function resolveProductImageForSelections(
  images: readonly ProductGalleryImage[],
  primaryImageUrl: string | null,
  selectedOptionValueIds: readonly string[],
): { url: string | null; alt: string | null } {
  const variantMatch = findGalleryImageForOptionValues(
    images,
    selectedOptionValueIds,
  );
  if (variantMatch) {
    return { url: variantMatch.publicUrl, alt: variantMatch.altText || null };
  }

  const primary = images.find((img) => img.isPrimary) ?? images[0] ?? null;
  if (primary) {
    return { url: primary.publicUrl, alt: primary.altText || null };
  }

  return { url: primaryImageUrl ?? null, alt: null };
}
