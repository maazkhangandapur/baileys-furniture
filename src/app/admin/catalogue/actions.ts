"use server";

import { revalidatePath, updateTag } from "next/cache";
import { toSafeAdminActionError } from "@/lib/admin/action-errors";
import {
  CATALOGUE_CACHE_TAG,
  CATEGORY_ROUTES_CACHE_TAG,
  PRODUCT_ROUTES_CACHE_TAG,
  categoryCacheTag,
  productCacheTag,
} from "@/lib/catalogue/cache";
import {
  updateBedAddonPriceForOwner,
  updateMaterialAdjustmentForOwner,
  updateProductDetailsForOwner,
  updateProductForOwner,
  updateProductTierPricesForOwner,
  updateWardrobeAddonPriceForOwner,
  type AdminBedAddonRow,
  type AdminMaterialAdjustmentRow,
  type AdminProductSummary,
  type AdminWardrobeAddonRow,
} from "@/lib/admin/catalogue.server";
import {
  createProductForOwner,
  saveProductConfigurationStructureForOwner,
  setProductArchiveStatusForOwner,
} from "@/lib/admin/catalogue-mutations.server";

export type UpdateProductActionResult =
  | { ok: true; product: AdminProductSummary }
  | { ok: false; error: string };

export async function updateProductAction(
  input: unknown,
): Promise<UpdateProductActionResult> {
  try {
    const product = await updateProductForOwner(input);

    // Invalidate fine-grained Next.js storefront cache tags immediately
    updateTag(CATALOGUE_CACHE_TAG);
    updateTag(productCacheTag(product.slug));
    updateTag(productCacheTag(product.product_code));
    updateTag(productCacheTag(product.id));

    // Revalidate paths
    revalidatePath("/");
    revalidatePath("/search/");
    revalidatePath("/products/[slug]", "page");
    revalidatePath(product.canonical_path, "page");
    revalidatePath("/[...categoryPath]", "page");
    revalidatePath("/admin/catalogue/");
    revalidatePath(`/admin/catalogue/${product.id}/`);

    return { ok: true, product };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update product. Please try again.",
      ),
    };
  }
}

export async function updateProductTierPricesAction(
  input: unknown,
): Promise<UpdateProductActionResult> {
  try {
    const product = await updateProductTierPricesForOwner(input);

    // Invalidate fine-grained Next.js storefront cache tags immediately
    updateTag(CATALOGUE_CACHE_TAG);
    updateTag(productCacheTag(product.slug));
    updateTag(productCacheTag(product.product_code));
    updateTag(productCacheTag(product.id));

    // Revalidate paths
    revalidatePath("/");
    revalidatePath("/search/");
    revalidatePath("/products/[slug]", "page");
    revalidatePath(product.canonical_path, "page");
    revalidatePath("/[...categoryPath]", "page");
    revalidatePath("/admin/catalogue/");
    revalidatePath(`/admin/catalogue/${product.id}/`);

    return { ok: true, product };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update product tier prices. Please try again.",
      ),
    };
  }
}

export type UpdateBedAddonActionResult =
  | { ok: true; row: AdminBedAddonRow }
  | { ok: false; error: string };

export async function updateBedAddonPriceAction(
  input: unknown,
): Promise<UpdateBedAddonActionResult> {
  try {
    const row = await updateBedAddonPriceForOwner(input);

    updateTag(CATALOGUE_CACHE_TAG);
    revalidatePath("/products/[slug]", "page");
    revalidatePath("/[...categoryPath]", "page");
    revalidatePath("/admin/catalogue/");

    return { ok: true, row };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update bed add-on price. Please try again.",
      ),
    };
  }
}

export type UpdateMaterialAdjustmentActionResult =
  | { ok: true; row: AdminMaterialAdjustmentRow }
  | { ok: false; error: string };

export async function updateMaterialAdjustmentAction(
  input: unknown,
): Promise<UpdateMaterialAdjustmentActionResult> {
  try {
    const row = await updateMaterialAdjustmentForOwner(input);

    updateTag(CATALOGUE_CACHE_TAG);
    if (row.product_id) {
      updateTag(productCacheTag(row.product_id));
      revalidatePath(`/admin/catalogue/${row.product_id}/`);
    }
    revalidatePath("/");
    revalidatePath("/search/");
    revalidatePath("/products/[slug]", "page");
    revalidatePath("/[...categoryPath]", "page");
    revalidatePath("/admin/catalogue/");

    return { ok: true, row };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update material price adjustment. Please try again.",
      ),
    };
  }
}

export type UpdateWardrobeAddonActionResult =
  | { ok: true; row: AdminWardrobeAddonRow }
  | { ok: false; error: string };

export async function updateWardrobeAddonPriceAction(
  input: unknown,
): Promise<UpdateWardrobeAddonActionResult> {
  try {
    const row = await updateWardrobeAddonPriceForOwner(input);

    updateTag(CATALOGUE_CACHE_TAG);
    revalidatePath("/products/[slug]", "page");
    revalidatePath("/[...categoryPath]", "page");
    revalidatePath("/admin/catalogue/");

    return { ok: true, row };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update wardrobe add-on price. Please try again.",
      ),
    };
  }
}
import {
  cleanupOrphanedProductImageUploadForOwner,
  createSignedProductImageUpload,
  deleteProductImageForOwner,
  listProductImagesForOwner,
  registerProductImageForOwner,
  reorderProductImagesForOwner,
  setPrimaryProductImageForOwner,
  updateProductImageMetaForOwner,
} from "@/lib/admin/product-media.server";
import type {
  AdminProductImageRow,
  AdminProductMediaPayload,
  SignedProductImageUploadResult,
} from "@/lib/admin/product-media-contract";

function invalidateProductMediaCache(product: {
  id: string;
  slug: string;
  product_code: string;
  canonical_path: string;
}) {
  updateTag(CATALOGUE_CACHE_TAG);
  updateTag(productCacheTag(product.slug));
  updateTag(productCacheTag(product.product_code));
  updateTag(productCacheTag(product.id));

  revalidatePath("/");
  revalidatePath("/search/");
  revalidatePath("/products/[slug]", "page");
  revalidatePath(product.canonical_path, "page");
  revalidatePath("/[...categoryPath]", "page");
  revalidatePath("/admin/catalogue/");
  revalidatePath(`/admin/catalogue/${product.id}/`);
}

export type CreateProductImageUploadUrlResult =
  | { ok: true; upload: SignedProductImageUploadResult }
  | { ok: false; error: string };

export async function createProductImageUploadUrlAction(input: {
  productId: string;
  fileName: string;
  contentType: string;
  fileSize: number;
}): Promise<CreateProductImageUploadUrlResult> {
  try {
    const upload = await createSignedProductImageUpload(
      input.productId,
      input.fileName,
      input.contentType,
      input.fileSize,
    );
    return { ok: true, upload };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to prepare image upload. Please try again.",
      ),
    };
  }
}

export type ListProductImagesActionResult =
  | { ok: true; data: AdminProductMediaPayload }
  | { ok: false; error: string };

export async function listProductImagesAction(
  productId: string,
): Promise<ListProductImagesActionResult> {
  try {
    const data = await listProductImagesForOwner(productId);
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to load product images. Please try again.",
      ),
    };
  }
}

export type RegisterProductImageActionResult =
  | { ok: true; image: AdminProductImageRow }
  | { ok: false; error: string };

export async function registerProductImageAction(input: {
  productId: string;
  storagePath: string;
  altText?: string;
  optionValueId?: string | null;
}): Promise<RegisterProductImageActionResult> {
  try {
    const { image, product } = await registerProductImageForOwner(input);
    invalidateProductMediaCache(product);
    return { ok: true, image };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to save uploaded image. Please try again.",
      ),
    };
  }
}

export async function cleanupOrphanedProductImageUploadAction(input: {
  productId: string;
  storagePath: string;
}): Promise<{ ok: boolean }> {
  try {
    await cleanupOrphanedProductImageUploadForOwner(
      input.productId,
      input.storagePath,
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export type ProductImagesMutationActionResult =
  | { ok: true; images: AdminProductImageRow[] }
  | { ok: false; error: string };

export async function setPrimaryProductImageAction(input: {
  productId: string;
  imageId: string;
}): Promise<ProductImagesMutationActionResult> {
  try {
    const { images, product } = await setPrimaryProductImageForOwner(
      input.productId,
      input.imageId,
    );
    invalidateProductMediaCache(product);
    return { ok: true, images };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to set primary image. Please try again.",
      ),
    };
  }
}

export async function reorderProductImagesAction(input: {
  productId: string;
  orderedImageIds: string[];
}): Promise<ProductImagesMutationActionResult> {
  try {
    const { images, product } = await reorderProductImagesForOwner(
      input.productId,
      input.orderedImageIds,
    );
    invalidateProductMediaCache(product);
    return { ok: true, images };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to reorder product images. Please try again.",
      ),
    };
  }
}

export async function updateProductImageMetaAction(input: {
  productId: string;
  imageId: string;
  altText?: string;
  optionValueId?: string | null;
}): Promise<RegisterProductImageActionResult> {
  try {
    const { image, product } = await updateProductImageMetaForOwner(
      input.productId,
      input.imageId,
      {
        altText: input.altText,
        optionValueId: input.optionValueId,
      },
    );
    invalidateProductMediaCache(product);
    return { ok: true, image };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update image details. Please try again.",
      ),
    };
  }
}

export async function deleteProductImageAction(input: {
  productId: string;
  imageId: string;
}): Promise<ProductImagesMutationActionResult> {
  try {
    const { images, product } = await deleteProductImageForOwner(
      input.productId,
      input.imageId,
    );
    invalidateProductMediaCache(product);
    return { ok: true, images };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to delete product image. Please try again.",
      ),
    };
  }
}

export type UpdateProductDetailsActionResult = {
  success?: boolean;
  message?: string;
  error?: string;
  slug?: string;
};

export async function updateProductDetailsAction(
  productId: string,
  input: unknown,
): Promise<UpdateProductDetailsActionResult> {
  try {
    const { product, previousSlug } = await updateProductDetailsForOwner(
      productId,
      input,
    );

    updateTag(CATALOGUE_CACHE_TAG);
    updateTag(PRODUCT_ROUTES_CACHE_TAG);
    updateTag(productCacheTag(product.id));
    updateTag(productCacheTag(product.product_code));
    updateTag(productCacheTag(product.slug));
    if (previousSlug && previousSlug !== product.slug) {
      updateTag(productCacheTag(previousSlug));
      revalidatePath(`/products/${previousSlug}/`, "page");
    }

    revalidatePath("/products/[slug]", "page");
    revalidatePath(product.canonical_path, "page");
    revalidatePath("/[...categoryPath]", "page");
    revalidatePath("/admin/catalogue/");
    revalidatePath(`/admin/catalogue/${productId}/`);
    revalidatePath("/sitemap.xml");

    return {
      success: true,
      message: "Saved successfully. Storefront details and SEO updated.",
      slug: product.slug,
    };
  } catch (error) {
    console.error("[admin/catalogue] updateProductDetailsAction failed:", error);
    return {
      success: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update product details. Please try again.",
      ),
    };
  }
}

function invalidateProductStructureCache(
  product: {
    id: string;
    slug: string;
    product_code: string;
    canonical_path: string;
  },
  categoryPaths: readonly string[],
) {
  updateTag(CATALOGUE_CACHE_TAG);
  updateTag(PRODUCT_ROUTES_CACHE_TAG);
  updateTag(CATEGORY_ROUTES_CACHE_TAG);
  updateTag(productCacheTag(product.id));
  updateTag(productCacheTag(product.product_code));
  updateTag(productCacheTag(product.slug));

  for (const catPath of categoryPaths) {
    updateTag(categoryCacheTag(catPath));
    revalidatePath(catPath);
  }

  revalidatePath("/");
  revalidatePath("/search/");
  revalidatePath("/products/[slug]", "page");
  revalidatePath(product.canonical_path);
  revalidatePath("/[...categoryPath]", "page");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin/catalogue/");
  revalidatePath(`/admin/catalogue/${product.id}/`);
}

export type CreateProductActionResult =
  | {
      ok: true;
      product: {
        id: string;
        slug: string;
        product_code: string;
        canonical_path: string;
      };
    }
  | { ok: false; error: string };

export async function createProductAction(
  input: unknown,
): Promise<CreateProductActionResult> {
  try {
    const { product, categoryPaths } = await createProductForOwner(input);
    invalidateProductStructureCache(product, categoryPaths);

    return {
      ok: true,
      product: {
        id: product.id,
        slug: product.slug,
        product_code: product.product_code,
        canonical_path: product.canonical_path,
      },
    };
  } catch (error) {
    console.error("[admin/catalogue] createProductAction failed:", error);
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to create product. Please try again.",
      ),
    };
  }
}

export type SaveProductOptionsAndPricesResult =
  | {
      ok: true;
      message: string;
      fromPricePence: number;
    }
  | { ok: false; error: string };

export async function saveProductOptionsAndPricesAction(
  productId: string,
  input: unknown,
): Promise<SaveProductOptionsAndPricesResult> {
  try {
    const { product, categoryPaths } =
      await saveProductConfigurationStructureForOwner(productId, input);
    invalidateProductStructureCache(product, categoryPaths);

    return {
      ok: true,
      message: "Options, pricing tiers, and add-ons saved to storefront.",
      fromPricePence: product.from_price_pence,
    };
  } catch (error) {
    console.error(
      "[admin/catalogue] saveProductOptionsAndPricesAction failed:",
      error,
    );
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to save options and pricing. Please try again.",
      ),
    };
  }
}

export type ArchiveProductActionResult =
  | {
      ok: true;
      productId: string;
      archived: boolean;
      message: string;
    }
  | { ok: false; error: string };

export async function archiveProductAction(
  productId: string,
  archived: boolean,
): Promise<ArchiveProductActionResult> {
  try {
    const { product, categoryPaths, archived: nextArchived } =
      await setProductArchiveStatusForOwner(productId, archived);
    invalidateProductStructureCache(product, categoryPaths);

    return {
      ok: true,
      productId: product.id,
      archived: nextArchived,
      message: nextArchived
        ? `${product.product_code} archived and removed from storefront listings.`
        : `${product.product_code} restored to active storefront listings.`,
    };
  } catch (error) {
    console.error("[admin/catalogue] archiveProductAction failed:", error);
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update product archive status. Please try again.",
      ),
    };
  }
}

