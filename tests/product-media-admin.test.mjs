import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import nextConfig from "../next.config.ts";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const mediaContractModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "product-media-contract.ts"),
  ).href
);

const catalogueContractModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "catalogue-contract.ts"),
  ).href
);

const {
  ALLOWED_PRODUCT_IMAGE_MIME_TYPES,
  MAX_PRODUCT_IMAGE_BYTES,
  normalizeProductImageAltText,
  resolveProductImageMimeType,
  validateProductImageUploadMeta,
  validateStoragePathForProduct,
} = mediaContractModule;

const {
  computeAdminCatalogueCounts,
  filterAdminCatalogueProducts,
} = catalogueContractModule;

test("validateProductImageUploadMeta accepts allowed MIME types up to 10 MB", () => {
  assert.deepEqual(ALLOWED_PRODUCT_IMAGE_MIME_TYPES, [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
  ]);
  assert.equal(MAX_PRODUCT_IMAGE_BYTES, 10 * 1024 * 1024);

  assert.deepEqual(
    validateProductImageUploadMeta({
      fileName: "windsor-bed.webp",
      contentType: "image/webp",
      fileSize: 2_500_000,
    }),
    {
      fileName: "windsor-bed.webp",
      contentType: "image/webp",
      fileSize: 2_500_000,
      extension: "webp",
    },
  );

  assert.equal(
    validateProductImageUploadMeta({
      fileName: "front.JPG",
      contentType: "IMAGE/JPEG",
      fileSize: MAX_PRODUCT_IMAGE_BYTES,
    }).extension,
    "jpg",
  );

  assert.equal(
    validateProductImageUploadMeta({
      fileName: "detail.png",
      contentType: "image/png",
      fileSize: 1024,
    }).extension,
    "png",
  );

  assert.equal(
    validateProductImageUploadMeta({
      fileName: "hero.avif",
      contentType: "image/avif",
      fileSize: 1024,
    }).extension,
    "avif",
  );
});

test("validateProductImageUploadMeta rejects unsupported MIME types, invalid sizes, and bad filenames", () => {
  assert.throws(
    () =>
      validateProductImageUploadMeta({
        fileName: "animated.gif",
        contentType: "image/gif",
        fileSize: 5000,
      }),
    /Unsupported image format/,
  );

  assert.throws(
    () =>
      validateProductImageUploadMeta({
        fileName: "vector.svg",
        contentType: "image/svg+xml",
        fileSize: 5000,
      }),
    /Unsupported image format/,
  );

  assert.throws(
    () =>
      validateProductImageUploadMeta({
        fileName: "huge-photo.webp",
        contentType: "image/webp",
        fileSize: MAX_PRODUCT_IMAGE_BYTES + 1,
      }),
    /10 MB maximum size limit/,
  );

  assert.throws(
    () =>
      validateProductImageUploadMeta({
        fileName: "empty.webp",
        contentType: "image/webp",
        fileSize: 0,
      }),
    /Invalid image file size/,
  );

  assert.throws(
    () =>
      validateProductImageUploadMeta({
        fileName: "   ",
        contentType: "image/webp",
        fileSize: 1024,
      }),
    /Invalid image file name/,
  );
});

test("validateStoragePathForProduct enforces per-product prefix and rejects path traversal", () => {
  const productId = "90000000-0000-4000-8000-000000000001";
  const validPath = `products/${productId}/550e8400-e29b-41d4-a716-446655440000.webp`;
  assert.equal(validateStoragePathForProduct(productId, validPath), validPath);

  assert.throws(
    () =>
      validateStoragePathForProduct(
        productId,
        "products/90000000-0000-4000-8000-000000000099/other.webp",
      ),
    /Invalid storage path/,
  );

  assert.throws(
    () =>
      validateStoragePathForProduct(
        productId,
        `products/${productId}/../secret.webp`,
      ),
    /Invalid storage path/,
  );

  assert.throws(
    () =>
      validateStoragePathForProduct(
        productId,
        `products/${productId}/script.svg`,
      ),
    /Invalid storage path/,
  );

  assert.equal(normalizeProductImageAltText("  Chesterfield Sofa  "), "Chesterfield Sofa");
});

test("202612120001_product_images_storage.sql defines bucket, RLS, table, and indexes cleanly", async () => {
  const migrationSql = await readFile(
    path.join(
      repositoryRoot,
      "supabase",
      "migrations",
      "202612120001_product_images_storage.sql",
    ),
    "utf8",
  );

  assert.match(migrationSql, /insert into storage\.buckets/i);
  assert.match(migrationSql, /'product-images'/);
  assert.match(migrationSql, /10485760/);
  assert.match(
    migrationSql,
    /array\['image\/jpeg',\s*'image\/png',\s*'image\/webp',\s*'image\/avif'\]/i,
  );
  assert.match(migrationSql, /on conflict \(id\) do nothing/i);
  assert.match(migrationSql, /on storage\.objects for select/i);
  assert.match(migrationSql, /bucket_id = 'product-images'/i);

  assert.match(migrationSql, /create table if not exists public\.product_images/i);
  assert.match(migrationSql, /product_id uuid not null references public\.products\(id\) on delete cascade/i);
  assert.match(migrationSql, /storage_path text not null unique/i);
  assert.match(migrationSql, /option_value_id uuid null references public\.product_option_values\(id\) on delete set null/i);
  assert.match(
    migrationSql,
    /create unique index if not exists product_images_one_primary_idx[\s\S]*where is_primary = true/i,
  );
  assert.match(
    migrationSql,
    /create index if not exists product_images_product_sort_idx/i,
  );
  assert.match(migrationSql, /grant select on table public\.product_images to anon, authenticated/i);
  assert.match(migrationSql, /grant all on table public\.product_images to service_role/i);
});

test("next.config.ts configures images.remotePatterns for Supabase public storage", () => {
  const remotePatterns = nextConfig.images?.remotePatterns ?? [];
  assert.ok(Array.isArray(remotePatterns) && remotePatterns.length > 0);

  const hasSupabaseWildcard = remotePatterns.some(
    (entry) =>
      "hostname" in entry &&
      entry.protocol === "https" &&
      entry.hostname === "*.supabase.co" &&
      entry.pathname === "/storage/v1/object/public/**",
  );
  assert.equal(hasSupabaseWildcard, true);
});

test("admin media server actions, cache invalidation, and UI modal contract are wired", async () => {
  const [serverSource, actionsSource, dashboardSource, modalSource] =
    await Promise.all([
      readFile(
        path.join(repositoryRoot, "src", "lib", "admin", "product-media.server.ts"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "app", "admin", "catalogue", "actions.ts"),
        "utf8",
      ),
      readFile(
        path.join(
          repositoryRoot,
          "src",
          "components",
          "admin",
          "catalogue-dashboard.tsx",
        ),
        "utf8",
      ),
      readFile(
        path.join(
          repositoryRoot,
          "src",
          "components",
          "admin",
          "product-media-modal.tsx",
        ),
        "utf8",
      ),
    ]);

  assert.match(serverSource, /getCatalogueAdminContext\(\)/);
  assert.match(serverSource, /createSignedUploadUrl\(storagePath\)/);
  assert.match(serverSource, /\.remove\(\[target\.storage_path\]\)/);
  assert.match(
    serverSource,
    /\.order\("is_primary",\s*\{\s*ascending:\s*false\s*\}\)[\s\S]*\.order\("sort_order",\s*\{\s*ascending:\s*true\s*\}\)/,
  );
  assert.match(serverSource, /cleanupOrphanedProductImageUploadForOwner/);
  assert.match(serverSource, /fallbackPrimaryId/);

  assert.match(actionsSource, /export async function createProductImageUploadUrlAction/);
  assert.match(actionsSource, /export async function listProductImagesAction/);
  assert.match(actionsSource, /export async function registerProductImageAction/);
  assert.match(actionsSource, /export async function cleanupOrphanedProductImageUploadAction/);
  assert.match(actionsSource, /export async function setPrimaryProductImageAction/);
  assert.match(actionsSource, /export async function reorderProductImagesAction/);
  assert.match(actionsSource, /export async function updateProductImageMetaAction/);
  assert.match(actionsSource, /export async function deleteProductImageAction/);
  assert.match(actionsSource, /updateTag\(CATALOGUE_CACHE_TAG\)/);
  assert.match(actionsSource, /revalidatePath\("\/"\)/);
  assert.match(actionsSource, /revalidatePath\("\/search\/"\)/);
  assert.match(actionsSource, /revalidatePath\("\/admin\/catalogue\/"\)/);
  assert.match(actionsSource, /revalidatePath\(`\/admin\/catalogue\/\$\{product\.id\}\/`\)/);

  assert.match(dashboardSource, /ProductMediaModal/);
  assert.match(dashboardSource, /Media \(/);
  assert.match(dashboardSource, /Missing Images/);
  assert.match(dashboardSource, /primaryImageUrl/);
  assert.match(dashboardSource, /setProducts\(\[\.\.\.initialProducts\]\)/);

  assert.match(modalSource, /method:\s*"PUT"/);
  assert.match(modalSource, /"Content-Type":\s*contentType/);
  assert.match(modalSource, /role="alert"/);
  assert.match(modalSource, /Set Primary/);
  assert.match(modalSource, /registerProductImageAction/);
  assert.match(modalSource, /cleanupOrphanedProductImageUploadAction/);
});

test("resolveProductImageMimeType infers MIME from extension when file.type is empty", () => {
  assert.equal(resolveProductImageMimeType("ottoman.webp", ""), "image/webp");
  assert.equal(resolveProductImageMimeType("corner.AVIF", "   "), "image/avif");
  assert.equal(resolveProductImageMimeType("divan.jpeg", ""), "image/jpeg");
  assert.equal(resolveProductImageMimeType("sofa.jpg", ""), "image/jpeg");
  assert.equal(resolveProductImageMimeType("wardrobe.png", ""), "image/png");

  assert.deepEqual(
    validateProductImageUploadMeta({
      fileName: "windows-dragged.webp",
      contentType: "",
      fileSize: 512_000,
    }),
    {
      fileName: "windows-dragged.webp",
      contentType: "image/webp",
      fileSize: 512_000,
      extension: "webp",
    },
  );

  // Explicit unsupported MIME type must never be bypassed via extension
  assert.throws(
    () =>
      validateProductImageUploadMeta({
        fileName: "spoofed.webp",
        contentType: "image/gif",
        fileSize: 5000,
      }),
    /Unsupported image format/,
  );

  assert.throws(
    () =>
      validateProductImageUploadMeta({
        fileName: "unknown.bmp",
        contentType: "",
        fileSize: 5000,
      }),
    /Unsupported image format/,
  );
});

test("computeAdminCatalogueCounts and filterAdminCatalogueProducts support Missing Images filter", () => {
  const sampleProducts = [
    {
      name: "Windsor Bed",
      product_code: "BF-P001",
      slug: "windsor-bed",
      availability: "available",
      category_paths: ["/beds/", "/beds/divan-beds/"],
      imageCount: 0,
    },
    {
      name: "Savoy Bed",
      product_code: "BF-P002",
      slug: "savoy-bed",
      availability: "available",
      category_paths: ["/beds/", "/beds/ottoman-beds/"],
      imageCount: 3,
    },
    {
      name: "Milan Sofa",
      product_code: "BF-P003",
      slug: "milan-sofa",
      availability: "out_of_stock",
      category_paths: ["/sofas/"],
      imageCount: 0,
    },
  ];

  assert.deepEqual(computeAdminCatalogueCounts(sampleProducts), {
    all: 3,
    available: 2,
    out_of_stock: 1,
    missingImages: 2,
  });

  assert.deepEqual(
    filterAdminCatalogueProducts(sampleProducts, {
      search: "",
      availability: "all",
      categoryPath: null,
      missingImagesOnly: true,
    }).map((p) => p.product_code),
    ["BF-P001", "BF-P003"],
  );

  assert.deepEqual(
    filterAdminCatalogueProducts(sampleProducts, {
      search: "",
      availability: "available",
      categoryPath: "/beds/",
      missingImagesOnly: true,
    }).map((p) => p.product_code),
    ["BF-P001"],
  );
});

