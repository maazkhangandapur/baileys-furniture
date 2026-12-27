import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const editorContractModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "product-editor-contract.ts"),
  ).href
);
const metadataBuilderModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "seo", "product-metadata-builder.ts"),
  ).href
);

const {
  multilineToPipeString,
  pipeStringToMultiline,
  validateProductDetailsInput,
} = editorContractModule;
const { buildProductMetadataWithCanonical } = metadataBuilderModule;

function validEditorPayload(overrides = {}) {
  return {
    name: "Windsor Chesterfield Bed",
    h1: "Windsor Chesterfield Upholstered Bed",
    slug: "windsor-chesterfield-bed",
    subcategory_collection: "Chesterfield Beds",
    short_description: "Handcrafted British upholstered bed frame.",
    full_description: "Crafted to order in our Yorkshire workshop.",
    key_features: "Deep buttoned headboard\nSolid hardwood frame",
    confirmed_specs: "Origin: UK\nSafety: BS7177 Compliant",
    dimensions: "Double: W 145cm x L 205cm",
    seo_title: "Windsor Chesterfield Bed | Baileys Furniture",
    meta_description: "Shop our handcrafted Windsor Chesterfield Bed.",
    primary_keyword: "chesterfield bed",
    secondary_keywords: "upholstered bed\nwingback bed",
    og_title: "Windsor Chesterfield Bed — Luxury UK Craftsmanship",
    og_description: "Order handcrafted Windsor beds with White Glove delivery.",
    robots_directive: "index,follow",
    faq_prompts: "How long does delivery take?\nIs assembly available?",
    technical_notes: "Check doorway clearance for King size.",
    availability: "available",
    cod_eligible: true,
    ...overrides,
  };
}

test("pipeStringToMultiline and multilineToPipeString round-trip cleanly", () => {
  const multiline = pipeStringToMultiline(
    "Solid frame | Deep buttoned headboard | UK handcrafted",
  );
  assert.equal(
    multiline,
    "Solid frame\nDeep buttoned headboard\nUK handcrafted",
  );

  const normalized = multilineToPipeString(
    "  Solid frame \r\n\n Deep buttoned headboard | UK handcrafted  ",
  );
  assert.equal(
    normalized,
    "Solid frame | Deep buttoned headboard | UK handcrafted",
  );
  assert.equal(pipeStringToMultiline(null), "");
  assert.equal(multilineToPipeString("   "), "");
});

test("validateProductDetailsInput normalizes valid payloads and converts blanks to null", () => {
  const result = validateProductDetailsInput(
    validEditorPayload({
      slug: "  windsor-chesterfield-bed ",
      dimensions: "   ",
      og_title: "",
      og_description: null,
      technical_notes: "  ",
      robots_directive: "noindex,follow",
      availability: "out_of_stock",
      cod_eligible: false,
    }),
  );

  assert.equal(result.slug, "windsor-chesterfield-bed");
  assert.equal(
    result.key_features,
    "Deep buttoned headboard | Solid hardwood frame",
  );
  assert.equal(
    result.confirmed_specs,
    "Origin: UK | Safety: BS7177 Compliant",
  );
  assert.equal(result.faq_prompts, "How long does delivery take? | Is assembly available?");
  assert.equal(result.secondary_keywords, "upholstered bed | wingback bed");
  assert.equal(result.dimensions, null);
  assert.equal(result.og_title, null);
  assert.equal(result.og_description, null);
  assert.equal(result.technical_notes, null);
  assert.equal(result.robots_directive, "noindex,follow");
  assert.equal(result.availability, "out_of_stock");
  assert.equal(result.cod_eligible, false);
});

test("validateProductDetailsInput rejects invalid slugs, required fields, and bad directives", () => {
  assert.throws(
    () => validateProductDetailsInput(validEditorPayload({ slug: "Invalid Slug!" })),
    /Invalid slug/,
  );
  assert.throws(
    () => validateProductDetailsInput(validEditorPayload({ slug: "/products/bed/" })),
    /Invalid slug/,
  );
  assert.throws(
    () => validateProductDetailsInput(validEditorPayload({ name: "   " })),
    /product name/i,
  );
  assert.throws(
    () => validateProductDetailsInput(validEditorPayload({ h1: "" })),
    /H1 heading/i,
  );
  assert.throws(
    () => validateProductDetailsInput(validEditorPayload({ seo_title: "   " })),
    /SEO title/i,
  );
  assert.throws(
    () =>
      validateProductDetailsInput(
        validEditorPayload({ robots_directive: "noindex,nofollow" }),
      ),
    /Invalid robots directive/,
  );
  assert.throws(
    () => validateProductDetailsInput(validEditorPayload({ availability: "draft" })),
    /Availability must be/,
  );
  assert.throws(
    () => validateProductDetailsInput(validEditorPayload({ cod_eligible: "true" })),
    /COD eligibility must be a boolean/,
  );
});

test("buildProductMetadataWithCanonical honours og_title, og_description, and robots_directive", () => {
  const meta = buildProductMetadataWithCanonical(
    {
      name: "Windsor Bed",
      h1: "Windsor Upholstered Bed",
      seo_title: "Windsor Bed | Baileys Furniture",
      meta_description: "Standard search meta description.",
      short_description: "Short fallback.",
      og_title: "Custom Social OG Title",
      og_description: "Custom Social OG Description",
      robots_directive: "noindex,follow",
    },
    "https://baileysfurniture.co.uk/products/windsor-bed/",
    {
      primaryImageUrl:
        "https://cdn.example.supabase.co/storage/v1/object/public/product-images/windsor.webp",
      primaryImageAlt: "Windsor Bed Photo",
    },
  );

  assert.equal(meta.title, "Windsor Bed | Baileys Furniture");
  assert.equal(meta.description, "Standard search meta description.");
  assert.deepEqual(meta.robots, { index: false, follow: true });
  assert.equal(meta.openGraph?.title, "Custom Social OG Title");
  assert.equal(meta.openGraph?.description, "Custom Social OG Description");
  assert.equal(meta.twitter?.title, "Custom Social OG Title");
  assert.equal(meta.twitter?.description, "Custom Social OG Description");

  const defaultMeta = buildProductMetadataWithCanonical(
    {
      name: "Windsor Bed",
      h1: "Windsor Upholstered Bed",
      seo_title: "Windsor Bed | Baileys Furniture",
      meta_description: "Standard search meta description.",
      short_description: "Short fallback.",
      og_title: null,
      og_description: null,
      robots_directive: "index,follow",
    },
    "https://baileysfurniture.co.uk/products/windsor-bed/",
  );
  assert.deepEqual(defaultMeta.robots, { index: true, follow: true });
  assert.equal(defaultMeta.openGraph?.title, "Windsor Bed | Baileys Furniture");
  assert.equal(
    defaultMeta.openGraph?.description,
    "Standard search meta description.",
  );
});

test("202612130001_product_content_seo_fields.sql defines additive content/SEO columns", async () => {
  const migrationSql = await readFile(
    path.join(
      repositoryRoot,
      "supabase",
      "migrations",
      "202612130001_product_content_seo_fields.sql",
    ),
    "utf8",
  );

  assert.match(migrationSql, /alter table public\.products/i);
  assert.match(migrationSql, /add column if not exists dimensions text null/i);
  assert.match(migrationSql, /add column if not exists og_title text null/i);
  assert.match(migrationSql, /add column if not exists og_description text null/i);
  assert.match(
    migrationSql,
    /add column if not exists robots_directive text not null default 'index,follow'/i,
  );
  assert.match(
    migrationSql,
    /check \(robots_directive in \('index,follow', 'noindex,follow'\)\)/i,
  );
});

test("product editor route, server persistence, cache invalidation, and PDP wiring match specs", async () => {
  const [
    serverSource,
    actionsSource,
    editorPageSource,
    editorFormSource,
    dashboardSource,
    pdpSource,
  ] = await Promise.all([
    readFile(
      path.join(repositoryRoot, "src", "lib", "admin", "catalogue.server.ts"),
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
        "app",
        "admin",
        "catalogue",
        "[id]",
        "page.tsx",
      ),
      "utf8",
    ),
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "components",
        "admin",
        "product-editor-form.tsx",
      ),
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
      path.join(repositoryRoot, "src", "app", "products", "[slug]", "page.tsx"),
      "utf8",
    ),
  ]);

  assert.match(serverSource, /export async function getProductForEditor/);
  assert.match(serverSource, /export async function updateProductDetailsForOwner/);
  assert.match(serverSource, /seo_title_length:\s*seoTitleLength/);
  assert.match(serverSource, /meta_description_length:\s*metaDescriptionLength/);
  assert.match(serverSource, /canonical_path:\s*canonicalPath/);
  assert.match(serverSource, /Slug already in use/);

  assert.match(actionsSource, /export async function updateProductDetailsAction/);
  assert.match(actionsSource, /updateTag\(PRODUCT_ROUTES_CACHE_TAG\)/);
  assert.match(actionsSource, /productCacheTag\(previousSlug\)/);
  assert.match(actionsSource, /revalidatePath\(`\/admin\/catalogue\/\$\{productId\}\/`\)/);

  assert.match(editorPageSource, /getProductForEditor/);
  assert.match(editorPageSource, /notFound\(\)/);
  assert.match(editorPageSource, /ProductEditorForm/);

  assert.match(editorFormSource, /Save Details & SEO/);
  assert.match(editorFormSource, /Google Search Snippet Preview/);
  assert.match(editorFormSource, /ProductMediaManager/);
  assert.match(editorFormSource, /\/ 60 chars/);
  assert.match(editorFormSource, /\/ 160 chars/);

  assert.match(dashboardSource, /Edit Details & SEO/);
  assert.match(pdpSource, /product\.dimensions/);
});

test("resolveProductContentBlocks synthesizes legacy rows on null and honors custom arrays including []", async () => {
  const contentBlocksModule = await import(
    pathToFileURL(
      path.join(repositoryRoot, "src", "lib", "catalogue", "content-blocks.ts"),
    ).href
  );
  const { resolveProductContentBlocks, syncLegacyColumnsFromContentBlocks } =
    contentBlocksModule;

  // Legacy row (content_blocks = null/undefined)
  const legacyResolved = resolveProductContentBlocks({
    key_features: "Solid frame | Velvet finish",
    confirmed_specs: "Origin: UK | Safety: BS7177",
    dimensions: "Double: W 145cm\nKing: W 160cm",
    content_blocks: null,
  });
  assert.equal(legacyResolved.length, 3);
  assert.deepEqual(
    legacyResolved.map((b) => ({
      title: b.title,
      style: b.style,
      placement: b.placement,
      items: b.items,
    })),
    [
      {
        title: "Key Features",
        style: "bullets",
        placement: "main",
        items: ["Solid frame", "Velvet finish"],
      },
      {
        title: "Confirmed Specifications",
        style: "specs",
        placement: "aside",
        items: ["Origin: UK", "Safety: BS7177"],
      },
      {
        title: "Dimensions",
        style: "prose",
        placement: "aside",
        items: ["Double: W 145cm", "King: W 160cm"],
      },
    ],
  );

  // Explicit empty array stays empty (does not revive legacy columns)
  assert.deepEqual(
    resolveProductContentBlocks({
      key_features: "Solid frame",
      confirmed_specs: "Origin: UK",
      dimensions: "Double: 145cm",
      content_blocks: [],
    }),
    [],
  );

  // Custom array order & sync helper
  const custom = [
    {
      id: "care-1",
      title: "Care Instructions",
      style: "prose",
      placement: "main",
      items: ["Vacuum softly weekly."],
    },
    {
      id: "kf-1",
      title: "Key Features",
      style: "bullets",
      placement: "main",
      items: ["Handcrafted UK", "Plush upholstery"],
    },
  ];
  assert.equal(
    resolveProductContentBlocks({
      key_features: "",
      confirmed_specs: "",
      dimensions: null,
      content_blocks: custom,
    }).length,
    2,
  );
  assert.deepEqual(syncLegacyColumnsFromContentBlocks(custom), {
    key_features: "Handcrafted UK | Plush upholstery",
    confirmed_specs: "",
    dimensions: null,
  });
});

test("validateProductDetailsInput validates content_blocks and migration 202612240001 + UI markers exist", async () => {
  const validWithBlocks = validateProductDetailsInput({
    name: "Windsor Bed",
    h1: "Windsor Bed",
    slug: "windsor-bed",
    subcategory_collection: "Ottoman Beds",
    short_description: "Summary",
    full_description: "Full copy",
    key_features: "",
    confirmed_specs: "",
    dimensions: null,
    content_blocks: [
      {
        id: "kf-1",
        title: "Key Features",
        style: "bullets",
        placement: "main",
        items: ["Solid timber", "  Gas-lift storage  ", ""],
      },
      {
        id: "dim-1",
        title: "Dimensions",
        style: "prose",
        placement: "aside",
        items: ["Double: W 145cm"],
      },
    ],
    seo_title: "Windsor Bed | Baileys Furniture",
    meta_description: "Luxury UK ottoman bed.",
    primary_keyword: "windsor bed",
    secondary_keywords: "",
    og_title: null,
    og_description: null,
    robots_directive: "index,follow",
    internal_link_targets: "",
    faq_prompts: "",
    technical_notes: null,
    availability: "available",
    cod_eligible: true,
  });

  assert.equal(validWithBlocks.content_blocks?.length, 2);
  assert.equal(validWithBlocks.key_features, "Solid timber | Gas-lift storage");
  assert.equal(validWithBlocks.dimensions, "Double: W 145cm");

  // Explicit [] clears synced legacy values
  const clearedBlocks = validateProductDetailsInput({
    name: "Windsor Bed",
    h1: "Windsor Bed",
    slug: "windsor-bed",
    subcategory_collection: "Ottoman Beds",
    short_description: "",
    full_description: "",
    key_features: "Ignored when explicit empty blocks provided",
    confirmed_specs: "",
    dimensions: null,
    content_blocks: [],
    seo_title: "Windsor Bed",
    meta_description: "",
    primary_keyword: "",
    secondary_keywords: "",
    og_title: null,
    og_description: null,
    robots_directive: "index,follow",
    internal_link_targets: "",
    faq_prompts: "",
    technical_notes: null,
    availability: "available",
    cod_eligible: true,
  });
  assert.deepEqual(clearedBlocks.content_blocks, []);
  assert.equal(clearedBlocks.key_features, "");

  // Rejects empty section items and invalid style
  assert.throws(
    () =>
      validateProductDetailsInput({
        name: "Windsor Bed",
        h1: "Windsor Bed",
        slug: "windsor-bed",
        subcategory_collection: "Ottoman Beds",
        short_description: "",
        full_description: "",
        key_features: "",
        confirmed_specs: "",
        dimensions: null,
        content_blocks: [
          {
            id: "empty-1",
            title: "Empty Block",
            style: "bullets",
            placement: "main",
            items: ["   "],
          },
        ],
        seo_title: "Windsor Bed",
        meta_description: "",
        primary_keyword: "",
        secondary_keywords: "",
        og_title: null,
        og_description: null,
        robots_directive: "index,follow",
        internal_link_targets: "",
        faq_prompts: "",
        technical_notes: null,
        availability: "available",
        cod_eligible: true,
      }),
    /add at least one line/,
  );

  const [migrationSql, editorFormSource, pdpSource] = await Promise.all([
    readFile(
      path.join(
        repositoryRoot,
        "supabase",
        "migrations",
        "202612240001_product_content_blocks.sql",
      ),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "components", "admin", "product-editor-form.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "products", "[slug]", "page.tsx"),
      "utf8",
    ),
  ]);

  assert.match(migrationSql, /add column if not exists content_blocks jsonb null/i);
  assert.match(migrationSql, /jsonb_typeof\(content_blocks\) = 'array'/i);
  assert.match(editorFormSource, /Custom Product Sections/);
  assert.match(editorFormSource, /\+ Key Features|PRODUCT_CONTENT_BLOCK_PRESETS/);
  assert.match(editorFormSource, /Move Up/);
  assert.match(editorFormSource, /Remove Section/);
  assert.match(pdpSource, /resolveProductContentBlocks/);
});

