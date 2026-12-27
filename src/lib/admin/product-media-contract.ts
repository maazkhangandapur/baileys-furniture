export const PRODUCT_IMAGES_BUCKET = "product-images" as const;

export const MAX_PRODUCT_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_PRODUCT_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export type ProductImageMimeType =
  (typeof ALLOWED_PRODUCT_IMAGE_MIME_TYPES)[number];

const MIME_TO_EXTENSION: Record<ProductImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const EXTENSION_TO_MIME: Record<string, ProductImageMimeType> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

export type AdminProductImageRow = {
  id: string;
  product_id: string;
  storage_path: string;
  public_url: string;
  alt_text: string;
  sort_order: number;
  is_primary: boolean;
  option_value_id: string | null;
  created_at: string;
};

export type AdminProductOptionValueChoice = {
  id: string;
  group_name: string;
  label: string;
  value_key: string;
};

export type AdminProductMediaPayload = {
  productId: string;
  images: AdminProductImageRow[];
  optionValues: AdminProductOptionValueChoice[];
};

export type SignedProductImageUploadResult = {
  storagePath: string;
  token: string;
  signedUrl: string;
  publicUrl: string;
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function isAllowedProductImageMimeType(
  value: string,
): value is ProductImageMimeType {
  return (ALLOWED_PRODUCT_IMAGE_MIME_TYPES as readonly string[]).includes(
    value,
  );
}

/**
 * Resolves a validated image MIME type. When the browser supplies an empty
 * `contentType` (common on Windows for .webp / .avif files), infers the MIME
 * type from a known safe image file extension.
 */
export function resolveProductImageMimeType(
  fileName: string,
  contentType: string,
): ProductImageMimeType {
  const normalizedType =
    typeof contentType === "string" ? contentType.trim().toLowerCase() : "";

  if (normalizedType) {
    if (isAllowedProductImageMimeType(normalizedType)) {
      return normalizedType;
    }
    throw new Error(
      "Unsupported image format. Please upload JPEG, PNG, WebP, or AVIF images.",
    );
  }

  const extMatch = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  const inferred = extMatch
    ? EXTENSION_TO_MIME[extMatch[1].toLowerCase()]
    : undefined;

  if (!inferred) {
    throw new Error(
      "Unsupported image format. Please upload JPEG, PNG, WebP, or AVIF images.",
    );
  }

  return inferred;
}

/**
 * Validates upload metadata against the Supabase product-images bucket constraints
 * (JPEG, PNG, WebP, AVIF and up to 10 MB) and derives a canonical extension from
 * the verified MIME type rather than trusting raw filenames.
 */
export function validateProductImageUploadMeta(input: {
  fileName: string;
  contentType: string;
  fileSize: number;
}): {
  fileName: string;
  contentType: ProductImageMimeType;
  fileSize: number;
  extension: string;
} {
  const fileName =
    typeof input.fileName === "string" ? input.fileName.trim() : "";
  if (!fileName || fileName.length > 240) {
    throw new Error("Invalid image file name.");
  }

  const normalizedType = resolveProductImageMimeType(
    fileName,
    input.contentType,
  );

  if (
    typeof input.fileSize !== "number" ||
    !Number.isFinite(input.fileSize) ||
    input.fileSize <= 0
  ) {
    throw new Error("Invalid image file size.");
  }

  if (input.fileSize > MAX_PRODUCT_IMAGE_BYTES) {
    throw new Error("Image file exceeds the 10 MB maximum size limit.");
  }

  return {
    fileName,
    contentType: normalizedType,
    fileSize: Math.trunc(input.fileSize),
    extension: MIME_TO_EXTENSION[normalizedType],
  };
}

export function validateStoragePathForProduct(
  productId: string,
  storagePath: unknown,
): string {
  if (!isValidUuid(productId)) {
    throw new Error("Invalid product ID.");
  }
  if (typeof storagePath !== "string") {
    throw new Error("Invalid storage path.");
  }

  const trimmed = storagePath.trim();
  const expectedPrefix = `products/${productId}/`;
  if (
    !trimmed.startsWith(expectedPrefix) ||
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    /\s/.test(trimmed) ||
    !/\.(jpe?g|png|webp|avif)$/i.test(trimmed)
  ) {
    throw new Error("Invalid storage path for product.");
  }

  return trimmed;
}

export function normalizeProductImageAltText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, 240);
}
