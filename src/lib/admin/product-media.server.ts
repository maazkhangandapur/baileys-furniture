import "server-only";

import { createOrderBackendClient } from "@/lib/orders/database.server";
import { getCatalogueAdminContext } from "./catalogue.server";
import {
  isValidUuid,
  normalizeProductImageAltText,
  PRODUCT_IMAGES_BUCKET,
  validateProductImageUploadMeta,
  validateStoragePathForProduct,
  type AdminProductImageRow,
  type AdminProductMediaPayload,
  type AdminProductOptionValueChoice,
  type SignedProductImageUploadResult,
} from "./product-media-contract";

type ProductCacheIdentity = {
  id: string;
  slug: string;
  product_code: string;
  canonical_path: string;
};

async function requireExistingProduct(
  backend: ReturnType<typeof createOrderBackendClient>,
  productId: string,
): Promise<ProductCacheIdentity> {
  if (!isValidUuid(productId)) {
    throw new Error("Invalid product ID.");
  }

  const { data: product, error } = await backend
    .from("products")
    .select("id, slug, product_code, canonical_path")
    .eq("id", productId)
    .maybeSingle();

  if (error || !product) {
    throw new Error(`Product not found: ${error?.message || productId}`);
  }

  return product;
}

async function fetchOrderedImages(
  backend: ReturnType<typeof createOrderBackendClient>,
  productId: string,
): Promise<AdminProductImageRow[]> {
  const { data, error } = await backend
    .from("product_images")
    .select(
      "id, product_id, storage_path, public_url, alt_text, sort_order, is_primary, option_value_id, created_at",
    )
    .eq("product_id", productId)
    .order("is_primary", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") {
      return [];
    }
    throw new Error(`Failed to load product images: ${error.message}`);
  }

  return (data as AdminProductImageRow[]) ?? [];
}

async function assertOptionValueBelongsToProduct(
  backend: ReturnType<typeof createOrderBackendClient>,
  productId: string,
  optionValueId: string | null | undefined,
): Promise<string | null> {
  if (optionValueId === undefined || optionValueId === null || optionValueId === "") {
    return null;
  }

  if (!isValidUuid(optionValueId)) {
    throw new Error("Invalid option value ID.");
  }

  const { data: valueRow, error: valError } = await backend
    .from("product_option_values")
    .select("id, option_group_id")
    .eq("id", optionValueId)
    .maybeSingle();

  if (valError || !valueRow) {
    throw new Error("Invalid option value ID.");
  }

  const { data: groupRow, error: groupError } = await backend
    .from("product_options")
    .select("id, product_id")
    .eq("id", valueRow.option_group_id)
    .eq("product_id", productId)
    .maybeSingle();

  if (groupError || !groupRow) {
    throw new Error("Invalid option value ID for this product.");
  }

  return valueRow.id;
}

export async function createSignedProductImageUpload(
  productId: string,
  fileName: string,
  contentType: string,
  fileSize: number,
): Promise<SignedProductImageUploadResult> {
  await getCatalogueAdminContext();

  const meta = validateProductImageUploadMeta({
    fileName,
    contentType,
    fileSize,
  });

  const backend = createOrderBackendClient();
  await requireExistingProduct(backend, productId);

  const storagePath = `products/${productId}/${crypto.randomUUID()}.${meta.extension}`;

  const { data, error } = await backend.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data) {
    throw new Error(
      `Failed to create signed image upload URL: ${error?.message || "Unknown storage error"}`,
    );
  }

  const { data: publicUrlData } = backend.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(storagePath);

  return {
    storagePath,
    token: data.token,
    signedUrl: data.signedUrl,
    publicUrl: publicUrlData.publicUrl,
  };
}

export async function fetchProductMediaPayloadForBackend(
  backend: ReturnType<typeof createOrderBackendClient>,
  productId: string,
): Promise<AdminProductMediaPayload> {
  const [images, groupsRes] = await Promise.all([
    fetchOrderedImages(backend, productId),
    backend
      .from("product_options")
      .select("id, group_name, display_order")
      .eq("product_id", productId)
      .eq("option_kind", "VARIANT")
      .order("display_order", { ascending: true }),
  ]);

  if (groupsRes.error) {
    throw new Error(
      `Failed to load product option groups: ${groupsRes.error.message}`,
    );
  }

  const groups = groupsRes.data ?? [];
  const optionValues: AdminProductOptionValueChoice[] = [];

  if (groups.length > 0) {
    const groupById = new Map<string, string>();
    const groupOrderById = new Map<string, number>();
    for (const group of groups) {
      groupById.set(group.id, group.group_name || "Variant");
      groupOrderById.set(group.id, group.display_order);
    }

    const { data: valuesData, error: valuesError } = await backend
      .from("product_option_values")
      .select("id, option_group_id, value_key, label, display_order")
      .in("option_group_id", Array.from(groupById.keys()))
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (valuesError) {
      throw new Error(
        `Failed to load product option values: ${valuesError.message}`,
      );
    }

    const sortedValues = [...(valuesData ?? [])].sort((a, b) => {
      const groupDiff =
        (groupOrderById.get(a.option_group_id) ?? 0) -
        (groupOrderById.get(b.option_group_id) ?? 0);
      if (groupDiff !== 0) return groupDiff;
      return a.display_order - b.display_order;
    });

    for (const val of sortedValues) {
      optionValues.push({
        id: val.id,
        group_name: groupById.get(val.option_group_id) ?? "Variant",
        label: val.label,
        value_key: val.value_key,
      });
    }
  }

  return {
    productId,
    images,
    optionValues,
  };
}

export async function listProductImagesForOwner(
  productId: string,
): Promise<AdminProductMediaPayload> {
  await getCatalogueAdminContext();

  const backend = createOrderBackendClient();
  await requireExistingProduct(backend, productId);

  return await fetchProductMediaPayloadForBackend(backend, productId);
}

async function removeUnregisteredStorageObject(
  backend: ReturnType<typeof createOrderBackendClient>,
  productId: string,
  storagePath: string,
): Promise<boolean> {
  const { data: existingRow, error: lookupError } = await backend
    .from("product_images")
    .select("id")
    .eq("product_id", productId)
    .eq("storage_path", storagePath)
    .maybeSingle();

  if (lookupError || existingRow) {
    return false;
  }

  const { error: removeError } = await backend.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .remove([storagePath]);

  if (removeError) {
    console.warn(
      `Failed to clean up orphaned storage object ${storagePath}: ${removeError.message}`,
    );
    return false;
  }

  return true;
}

export async function cleanupOrphanedProductImageUploadForOwner(
  productId: string,
  storagePath: string,
): Promise<{ removed: boolean }> {
  await getCatalogueAdminContext();

  const backend = createOrderBackendClient();
  const product = await requireExistingProduct(backend, productId);
  const safePath = validateStoragePathForProduct(product.id, storagePath);
  const removed = await removeUnregisteredStorageObject(
    backend,
    product.id,
    safePath,
  );
  return { removed };
}

export async function registerProductImageForOwner(input: {
  productId: string;
  storagePath: string;
  altText?: string;
  optionValueId?: string | null;
}): Promise<{
  image: AdminProductImageRow;
  product: ProductCacheIdentity;
}> {
  await getCatalogueAdminContext();

  const backend = createOrderBackendClient();
  const product = await requireExistingProduct(backend, input.productId);
  const storagePath = validateStoragePathForProduct(
    product.id,
    input.storagePath,
  );
  const altText = normalizeProductImageAltText(input.altText);
  const optionValueId = await assertOptionValueBelongsToProduct(
    backend,
    product.id,
    input.optionValueId,
  );

  const existingImages = await fetchOrderedImages(backend, product.id);
  const hasPrimary = existingImages.some((img) => img.is_primary);
  const nextSortOrder =
    existingImages.length === 0
      ? 0
      : Math.max(...existingImages.map((img) => img.sort_order)) + 1;

  const { data: publicUrlData } = backend.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(storagePath);

  const { data: inserted, error: insertError } = await backend
    .from("product_images")
    .insert({
      product_id: product.id,
      storage_path: storagePath,
      public_url: publicUrlData.publicUrl,
      alt_text: altText,
      sort_order: nextSortOrder,
      is_primary: !hasPrimary,
      option_value_id: optionValueId,
    })
    .select(
      "id, product_id, storage_path, public_url, alt_text, sort_order, is_primary, option_value_id, created_at",
    )
    .single();

  if (insertError || !inserted) {
    await removeUnregisteredStorageObject(backend, product.id, storagePath).catch(
      () => false,
    );
    throw new Error(
      `Failed to register product image: ${insertError?.message || "Unknown insert error"}`,
    );
  }

  return {
    image: inserted as AdminProductImageRow,
    product,
  };
}

export async function setPrimaryProductImageForOwner(
  productId: string,
  imageId: string,
): Promise<{
  images: AdminProductImageRow[];
  product: ProductCacheIdentity;
}> {
  await getCatalogueAdminContext();

  if (!isValidUuid(imageId)) {
    throw new Error("Invalid image ID.");
  }

  const backend = createOrderBackendClient();
  const product = await requireExistingProduct(backend, productId);

  const currentImages = await fetchOrderedImages(backend, product.id);
  const targetImage = currentImages.find((img) => img.id === imageId);

  if (!targetImage) {
    throw new Error("Product image not found for this product.");
  }

  if (!targetImage.is_primary) {
    const previousPrimary = currentImages.find((img) => img.is_primary) ?? null;

    // Clear existing primary first to satisfy product_images_one_primary_idx
    const { error: unsetError } = await backend
      .from("product_images")
      .update({ is_primary: false })
      .eq("product_id", product.id)
      .eq("is_primary", true);

    if (unsetError) {
      throw new Error(
        `Failed to update existing primary image: ${unsetError.message}`,
      );
    }

    const { data: promoted, error: setError } = await backend
      .from("product_images")
      .update({ is_primary: true })
      .eq("id", imageId)
      .eq("product_id", product.id)
      .select("id")
      .maybeSingle();

    if (setError || !promoted) {
      const fallbackPrimaryId = previousPrimary?.id ?? currentImages[0]?.id;
      if (fallbackPrimaryId) {
        await backend
          .from("product_images")
          .update({ is_primary: true })
          .eq("id", fallbackPrimaryId)
          .eq("product_id", product.id);
      }
      throw new Error(
        `Failed to set primary image: ${setError?.message || "Target image could not be promoted."}`,
      );
    }
  }

  const images = await fetchOrderedImages(backend, product.id);
  return { images, product };
}

export async function reorderProductImagesForOwner(
  productId: string,
  orderedImageIds: readonly string[],
): Promise<{
  images: AdminProductImageRow[];
  product: ProductCacheIdentity;
}> {
  await getCatalogueAdminContext();

  if (!Array.isArray(orderedImageIds) || orderedImageIds.length === 0) {
    throw new Error("Invalid image order list.");
  }

  const uniqueIds = new Set<string>();
  for (const id of orderedImageIds) {
    if (!isValidUuid(id) || uniqueIds.has(id)) {
      throw new Error("Invalid or duplicate image ID in reorder list.");
    }
    uniqueIds.add(id);
  }

  const backend = createOrderBackendClient();
  const product = await requireExistingProduct(backend, productId);

  const existing = await fetchOrderedImages(backend, product.id);
  const existingIdSet = new Set(existing.map((img) => img.id));

  if (
    existing.length !== orderedImageIds.length ||
    orderedImageIds.some((id) => !existingIdSet.has(id))
  ) {
    throw new Error("Invalid image order list for this product.");
  }

  for (let index = 0; index < orderedImageIds.length; index++) {
    const id = orderedImageIds[index];
    const { error } = await backend
      .from("product_images")
      .update({ sort_order: index })
      .eq("id", id)
      .eq("product_id", product.id);

    if (error) {
      throw new Error(`Failed to reorder product images: ${error.message}`);
    }
  }

  const images = await fetchOrderedImages(backend, product.id);
  return { images, product };
}

export async function updateProductImageMetaForOwner(
  productId: string,
  imageId: string,
  meta: {
    altText?: string;
    optionValueId?: string | null;
  },
): Promise<{
  image: AdminProductImageRow;
  product: ProductCacheIdentity;
}> {
  await getCatalogueAdminContext();

  if (!isValidUuid(imageId)) {
    throw new Error("Invalid image ID.");
  }

  const backend = createOrderBackendClient();
  const product = await requireExistingProduct(backend, productId);
  const altText = normalizeProductImageAltText(meta.altText);
  const optionValueId = await assertOptionValueBelongsToProduct(
    backend,
    product.id,
    meta.optionValueId,
  );

  const { data: updated, error } = await backend
    .from("product_images")
    .update({
      alt_text: altText,
      option_value_id: optionValueId,
    })
    .eq("id", imageId)
    .eq("product_id", product.id)
    .select(
      "id, product_id, storage_path, public_url, alt_text, sort_order, is_primary, option_value_id, created_at",
    )
    .maybeSingle();

  if (error || !updated) {
    throw new Error(
      `Product image not found or could not be updated: ${error?.message || imageId}`,
    );
  }

  return {
    image: updated as AdminProductImageRow,
    product,
  };
}

export async function deleteProductImageForOwner(
  productId: string,
  imageId: string,
): Promise<{
  images: AdminProductImageRow[];
  product: ProductCacheIdentity;
}> {
  await getCatalogueAdminContext();

  if (!isValidUuid(imageId)) {
    throw new Error("Invalid image ID.");
  }

  const backend = createOrderBackendClient();
  const product = await requireExistingProduct(backend, productId);

  const { data: target, error: fetchError } = await backend
    .from("product_images")
    .select("id, storage_path, is_primary")
    .eq("id", imageId)
    .eq("product_id", product.id)
    .maybeSingle();

  if (fetchError || !target) {
    throw new Error("Product image not found for this product.");
  }

  const { error: deleteError } = await backend
    .from("product_images")
    .delete()
    .eq("id", imageId)
    .eq("product_id", product.id);

  if (deleteError) {
    throw new Error(`Failed to delete product image: ${deleteError.message}`);
  }

  // Remove backing file from Supabase Storage (non-fatal if already absent)
  const { error: removeError } = await backend.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .remove([target.storage_path]);
  if (removeError) {
    console.warn(
      `Failed to remove storage object ${target.storage_path}: ${removeError.message}`,
    );
  }

  let remaining = await fetchOrderedImages(backend, product.id);
  if (target.is_primary && remaining.length > 0 && !remaining.some((i) => i.is_primary)) {
    const nextPrimaryId = remaining[0].id;
    const { error: promoteError } = await backend
      .from("product_images")
      .update({ is_primary: true })
      .eq("id", nextPrimaryId)
      .eq("product_id", product.id);

    if (promoteError) {
      throw new Error(
        `Failed to promote replacement primary image: ${promoteError.message}`,
      );
    }
    remaining = await fetchOrderedImages(backend, product.id);
  }

  return {
    images: remaining,
    product,
  };
}
