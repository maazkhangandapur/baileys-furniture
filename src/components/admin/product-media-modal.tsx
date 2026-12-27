"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  cleanupOrphanedProductImageUploadAction,
  createProductImageUploadUrlAction,
  deleteProductImageAction,
  listProductImagesAction,
  registerProductImageAction,
  reorderProductImagesAction,
  setPrimaryProductImageAction,
  updateProductImageMetaAction,
} from "@/app/admin/catalogue/actions";
import type { AdminProductSummary } from "@/lib/admin/catalogue-contract";
import {
  ALLOWED_PRODUCT_IMAGE_MIME_TYPES,
  validateProductImageUploadMeta,
  type AdminProductImageRow,
  type AdminProductOptionValueChoice,
} from "@/lib/admin/product-media-contract";

type MetaDraft = {
  altText: string;
  optionValueId: string;
};

type ProductMediaManagerProps = Readonly<{
  productId: string;
  productName: string;
  initialImages?: readonly AdminProductImageRow[];
  initialOptionValues?: readonly AdminProductOptionValueChoice[];
  onProductMediaUpdated?: (
    productId: string,
    summary: { imageCount: number; primaryImageUrl: string | null },
  ) => void;
  onBusyChange?: (busy: boolean) => void;
  onImageCountChange?: (count: number) => void;
}>;

type ProductMediaModalProps = Readonly<{
  product: AdminProductSummary;
  onClose: () => void;
  onProductMediaUpdated: (
    productId: string,
    summary: { imageCount: number; primaryImageUrl: string | null },
  ) => void;
}>;

function summarizeImages(images: readonly AdminProductImageRow[]): {
  imageCount: number;
  primaryImageUrl: string | null;
} {
  const primary = images.find((img) => img.is_primary) ?? images[0] ?? null;
  return {
    imageCount: images.length,
    primaryImageUrl: primary?.public_url ?? null,
  };
}

function buildInitialDrafts(
  rows: readonly AdminProductImageRow[],
): Record<string, MetaDraft> {
  const next: Record<string, MetaDraft> = {};
  for (const row of rows) {
    next[row.id] = {
      altText: row.alt_text,
      optionValueId: row.option_value_id ?? "",
    };
  }
  return next;
}

export function ProductMediaManager({
  productId,
  productName,
  initialImages,
  initialOptionValues,
  onProductMediaUpdated,
  onBusyChange,
  onImageCountChange,
}: ProductMediaManagerProps) {
  const hasInitialData = initialImages !== undefined;
  const [images, setImages] = useState<AdminProductImageRow[]>(() =>
    initialImages ? [...initialImages] : [],
  );
  const [fetchedOptionValues, setFetchedOptionValues] = useState<
    AdminProductOptionValueChoice[]
  >([]);
  const optionValues = initialOptionValues ?? fetchedOptionValues;
  const [loading, setLoading] = useState(!hasInitialData);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [busyImageId, setBusyImageId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [metaDrafts, setMetaDrafts] = useState<Record<string, MetaDraft>>(() =>
    initialImages ? buildInitialDrafts(initialImages) : {},
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isBusy = uploadingCount > 0 || busyImageId !== null || reordering;

  useEffect(() => {
    onBusyChange?.(isBusy);
  }, [isBusy, onBusyChange]);

  useEffect(() => {
    onImageCountChange?.(images.length);
  }, [images.length, onImageCountChange]);

  const syncDraftsFromImages = useCallback(
    (rows: readonly AdminProductImageRow[]) => {
      setMetaDrafts(buildInitialDrafts(rows));
    },
    [],
  );

  const applyUpdatedImages = useCallback(
    (nextImages: AdminProductImageRow[]) => {
      setImages(nextImages);
      syncDraftsFromImages(nextImages);
      onProductMediaUpdated?.(productId, summarizeImages(nextImages));
    },
    [onProductMediaUpdated, productId, syncDraftsFromImages],
  );

  useEffect(() => {
    if (hasInitialData) return;
    let active = true;

    void listProductImagesAction(productId).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setErrorMessage(res.error);
        setLoading(false);
        return;
      }
      setFetchedOptionValues(res.data.optionValues);
      setImages(res.data.images);
      syncDraftsFromImages(res.data.images);
      onProductMediaUpdated?.(productId, summarizeImages(res.data.images));
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [hasInitialData, onProductMediaUpdated, productId, syncDraftsFromImages]);

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    setErrorMessage(null);
    setStatusMessage(null);

    const validatedFiles: Array<{ file: File; contentType: string }> = [];
    for (const file of files) {
      try {
        const meta = validateProductImageUploadMeta({
          fileName: file.name,
          contentType: file.type,
          fileSize: file.size,
        });
        validatedFiles.push({ file, contentType: meta.contentType });
      } catch (err) {
        setErrorMessage(
          `${file.name}: ${err instanceof Error ? err.message : "Invalid image file."}`,
        );
        return;
      }
    }

    setUploadingCount(validatedFiles.length);
    let currentImages = [...images];
    let uploadedCount = 0;

    try {
      for (const { file, contentType } of validatedFiles) {
        const signedRes = await createProductImageUploadUrlAction({
          productId,
          fileName: file.name,
          contentType,
          fileSize: file.size,
        });

        if (!signedRes.ok) {
          setErrorMessage(signedRes.error);
          break;
        }

        const uploadResponse = await fetch(signedRes.upload.signedUrl, {
          method: "PUT",
          headers: {
            "Content-Type": contentType,
            "x-upsert": "false",
          },
          body: file,
        });

        if (!uploadResponse.ok) {
          setErrorMessage(
            `Upload failed for "${file.name}" (HTTP ${uploadResponse.status}). Please try again.`,
          );
          break;
        }

        let registerRes;
        try {
          registerRes = await registerProductImageAction({
            productId,
            storagePath: signedRes.upload.storagePath,
            altText: productName,
          });
        } catch (registerErr) {
          await cleanupOrphanedProductImageUploadAction({
            productId,
            storagePath: signedRes.upload.storagePath,
          }).catch(() => {});
          throw registerErr;
        }

        if (!registerRes.ok) {
          await cleanupOrphanedProductImageUploadAction({
            productId,
            storagePath: signedRes.upload.storagePath,
          }).catch(() => {});
          setErrorMessage(registerRes.error);
          break;
        }

        currentImages = [...currentImages, registerRes.image];
        applyUpdatedImages(currentImages);
        uploadedCount += 1;
        setUploadingCount((prev) => Math.max(0, prev - 1));
      }

      if (uploadedCount > 0) {
        setStatusMessage(
          `Uploaded ${uploadedCount} ${uploadedCount === 1 ? "image" : "images"} successfully.`,
        );
      }
    } catch {
      setErrorMessage("Network error while uploading image. Please try again.");
    } finally {
      setUploadingCount(0);
    }
  }

  async function handleSetPrimary(imageId: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyImageId(imageId);
    try {
      const res = await setPrimaryProductImageAction({
        productId,
        imageId,
      });
      if (!res.ok) {
        setErrorMessage(res.error);
        return;
      }
      applyUpdatedImages(res.images);
      setStatusMessage("Primary product image updated.");
    } finally {
      setBusyImageId(null);
    }
  }

  async function handleMoveImage(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) return;

    const reordered = [...images];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setErrorMessage(null);
    setStatusMessage(null);
    setReordering(true);
    setImages(reordered);

    try {
      const res = await reorderProductImagesAction({
        productId,
        orderedImageIds: reordered.map((img) => img.id),
      });
      if (!res.ok) {
        setErrorMessage(res.error);
        setImages(images);
        return;
      }
      applyUpdatedImages(res.images);
      setStatusMessage("Image display order updated.");
    } finally {
      setReordering(false);
    }
  }

  async function handleSaveMeta(image: AdminProductImageRow) {
    const draft = metaDrafts[image.id];
    if (!draft) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setBusyImageId(image.id);

    try {
      const res = await updateProductImageMetaAction({
        productId,
        imageId: image.id,
        altText: draft.altText,
        optionValueId: draft.optionValueId || null,
      });
      if (!res.ok) {
        setErrorMessage(res.error);
        return;
      }
      const nextImages = images.map((item) =>
        item.id === image.id ? res.image : item,
      );
      applyUpdatedImages(nextImages);
      setStatusMessage("Image details saved.");
    } finally {
      setBusyImageId(null);
    }
  }

  async function handleDeleteImage(imageId: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyImageId(imageId);

    try {
      const res = await deleteProductImageAction({
        productId,
        imageId,
      });
      if (!res.ok) {
        setErrorMessage(res.error);
        return;
      }
      setConfirmDeleteId(null);
      applyUpdatedImages(res.images);
      setStatusMessage("Image deleted.");
    } finally {
      setBusyImageId(null);
    }
  }

  const inputId = `product-media-upload-input-${productId}`;

  return (
    <div className="space-y-5">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && !errorMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800"
        >
          {statusMessage}
        </div>
      )}

      {/* Upload Picker */}
      <div className="rounded-2xl border border-dashed border-[#C7BBA9] bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#1A1816]">
              Upload Product Photos
            </h3>
            <p className="mt-0.5 text-xs text-[#5C5751]">
              JPEG, PNG, WebP, or AVIF up to 10 MB per image. Uploads directly
              to secure storage.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ALLOWED_PRODUCT_IMAGE_MIME_TYPES.join(",")}
              disabled={isBusy || loading}
              onChange={(e) => void handleFilesSelected(e.target.files)}
              className="sr-only"
              id={inputId}
            />
            <label
              htmlFor={inputId}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold shadow-xs transition-colors ${
                isBusy || loading
                  ? "cursor-not-allowed bg-stone-200 text-stone-500"
                  : "bg-[#8C5E35] text-white hover:bg-[#724B2A]"
              }`}
            >
              {uploadingCount > 0
                ? `Uploading (${uploadingCount} remaining)…`
                : "Choose Images"}
            </label>
          </div>
        </div>
      </div>

      {/* Gallery List */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-64 animate-pulse rounded-2xl border border-[#EAE3D6] bg-white"
            />
          ))}
        </div>
      ) : images.length === 0 ? (
        <div className="rounded-2xl border border-[#EAE3D6] bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-[#1A1816]">
            No product photos uploaded yet
          </p>
          <p className="mt-1 text-xs text-[#5C5751]">
            The storefront currently displays a category silhouette until at
            least one photo is uploaded.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {images.map((img, index) => {
            const draft = metaDrafts[img.id] ?? {
              altText: img.alt_text,
              optionValueId: img.option_value_id ?? "",
            };
            const isMetaDirty =
              draft.altText !== img.alt_text ||
              draft.optionValueId !== (img.option_value_id ?? "");
            const isCardBusy = busyImageId === img.id || reordering;

            return (
              <div
                key={img.id}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors ${
                  img.is_primary
                    ? "border-[#2B4336] ring-1 ring-[#2B4336]/20"
                    : "border-[#EAE3D6]"
                }`}
              >
                {/* Preview Frame */}
                <div className="relative aspect-[4/3] w-full bg-[#FAF7F2]">
                  <Image
                    src={img.public_url}
                    alt={img.alt_text || productName}
                    fill
                    sizes="(max-width: 640px) 100vw, 400px"
                    unoptimized
                    className="object-cover"
                  />

                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span className="rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                      #{index + 1}
                    </span>
                    {img.is_primary && (
                      <span className="rounded-md bg-[#2B4336] px-2 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                        Primary
                      </span>
                    )}
                  </div>
                </div>

                {/* Controls & Metadata */}
                <div className="flex flex-1 flex-col gap-3 p-4">
                  {/* Reorder + Primary + Delete row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={index === 0 || isBusy}
                        onClick={() => void handleMoveImage(index, -1)}
                        aria-label={`Move image ${index + 1} left`}
                        className="rounded-lg border border-[#EAE3D6] bg-[#FAF7F2] px-2.5 py-1 text-xs font-semibold text-[#1A1816] hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        ← Move Left
                      </button>
                      <button
                        type="button"
                        disabled={index === images.length - 1 || isBusy}
                        onClick={() => void handleMoveImage(index, 1)}
                        aria-label={`Move image ${index + 1} right`}
                        className="rounded-lg border border-[#EAE3D6] bg-[#FAF7F2] px-2.5 py-1 text-xs font-semibold text-[#1A1816] hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Move Right →
                      </button>
                    </div>

                    {!img.is_primary && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetPrimary(img.id)}
                        className="rounded-lg border border-[#8C5E35]/40 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-[#8C5E35] hover:bg-amber-100 disabled:opacity-50"
                      >
                        Set Primary
                      </button>
                    )}
                  </div>

                  {/* Alt text */}
                  <div className="space-y-1">
                    <label
                      htmlFor={`alt-${img.id}`}
                      className="block text-[11px] font-semibold uppercase tracking-wide text-[#5C5751]"
                    >
                      Alt Text
                    </label>
                    <input
                      id={`alt-${img.id}`}
                      type="text"
                      maxLength={240}
                      disabled={isCardBusy}
                      value={draft.altText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMetaDrafts((prev) => ({
                          ...prev,
                          [img.id]: { ...draft, altText: val },
                        }));
                      }}
                      placeholder={`Describe ${productName}`}
                      className="w-full rounded-lg border border-[#EAE3D6] bg-white px-2.5 py-1.5 text-xs text-[#1A1816] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
                    />
                  </div>

                  {/* Optional variant / colour link */}
                  {optionValues.length > 0 && (
                    <div className="space-y-1">
                      <label
                        htmlFor={`variant-${img.id}`}
                        className="block text-[11px] font-semibold uppercase tracking-wide text-[#5C5751]"
                      >
                        Linked Colour / Variant (Optional)
                      </label>
                      <select
                        id={`variant-${img.id}`}
                        disabled={isCardBusy}
                        value={draft.optionValueId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMetaDrafts((prev) => ({
                            ...prev,
                            [img.id]: { ...draft, optionValueId: val },
                          }));
                        }}
                        className="w-full rounded-lg border border-[#EAE3D6] bg-white px-2.5 py-1.5 text-xs text-[#1A1816] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
                      >
                        <option value="">General gallery photo</option>
                        {optionValues.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.group_name}: {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Save Details + Delete */}
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#EAE3D6]/70 pt-2">
                    {confirmDeleteId === img.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isCardBusy}
                          onClick={() => void handleDeleteImage(img.id)}
                          className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          disabled={isCardBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[#EAE3D6] px-2.5 py-1 text-xs font-medium text-[#5C5751] hover:bg-stone-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(img.id)}
                        className="rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!isMetaDirty || isBusy}
                      onClick={() => void handleSaveMeta(img)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        isMetaDirty
                          ? "bg-[#8C5E35] text-white hover:bg-[#724B2A]"
                          : "cursor-not-allowed bg-stone-100 text-stone-400"
                      } disabled:opacity-50`}
                    >
                      {busyImageId === img.id ? "Saving…" : "Save Details"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ProductMediaModal({
  product,
  onClose,
  onProductMediaUpdated,
}: ProductMediaModalProps) {
  const [isBusy, setIsBusy] = useState(false);
  const [imageCount, setImageCount] = useState(product.imageCount);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isBusy) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isBusy, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#EAE3D6] bg-[#FAF7F2] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE3D6] bg-white px-6 py-5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="media-modal-title"
                className="text-lg font-bold text-[#1A1816]"
              >
                Product Media: {product.name}
              </h2>
              <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-semibold text-amber-900">
                {product.product_code}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C5751]">
              <Link
                href={product.canonical_path}
                target="_blank"
                rel="noreferrer"
                className="text-[#8C5E35] hover:underline"
              >
                View Storefront page ↗
              </Link>
              <span>•</span>
              <span>
                {imageCount} {imageCount === 1 ? "image" : "images"} uploaded
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close media modal"
            className="rounded-full p-2 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          <ProductMediaManager
            productId={product.id}
            productName={product.name}
            onProductMediaUpdated={onProductMediaUpdated}
            onBusyChange={setIsBusy}
            onImageCountChange={setImageCount}
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#EAE3D6] bg-white px-6 py-4">
          <span className="text-xs text-[#5C5751]">
            Storefront gallery caches refresh automatically on changes.
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="rounded-xl bg-[#1A1816] px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
