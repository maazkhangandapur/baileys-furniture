import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const internalLinksModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "seo", "internal-links.ts"),
  ).href
);
const editorContractModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "product-editor-contract.ts"),
  ).href
);
const jsonLdModule = await import(
  pathToFileURL(path.join(repositoryRoot, "src", "lib", "seo", "json-ld.ts")).href
);
const metadataBuilderModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "seo", "product-metadata-builder.ts"),
  ).href
);
const linkPickerModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "admin", "internal-link-picker.ts"),
  ).href
);

const {
  formatSlugTitleFromPath,
  isSafeInternalPath,
  normalizeSafeInternalPath,
  parseInternalLinkTargets,
  parseSafeInternalLinks,
  stripInternalLinkMarkdown,
} = internalLinksModule;

const {
  filterCompleteProductFaqs,
  normalizeInternalLinkTargetsInput,
  parseProductFaqEntries,
  serializeProductFaqEntries,
  validateProductDetailsInput,
} = editorContractModule;

const { buildFaqPageJsonLd, buildProductJsonLd, serializeJsonLd } = jsonLdModule;
const { buildProductMetadataWithCanonical } = metadataBuilderModule;
const { applyInternalLinkToText, filterInternalLinkOptions } = linkPickerModule;

function baseEditorPayload(overrides = {}) {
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
    og_title: null,
    og_description: null,
    robots_directive: "index,follow",
    internal_link_targets: "/beds/ottoman-beds/\n/products/cambridge-bed/",
    faq_prompts:
      "How long does UK delivery take? :: Most orders arrive within 7 to 14 working days.",
    technical_notes: null,
    availability: "available",
    cod_eligible: true,
    ...overrides,
  };
}

test("parseSafeInternalLinks tokenizes valid relative links and normalizes trailing slashes", () => {
  const input =
    "Explore our [Ottoman Beds](/beds/ottoman-beds) and [Windsor Bed](/products/windsor-bed/?size=king#details) collections.";
  const tokens = parseSafeInternalLinks(input);

  assert.deepEqual(tokens, [
    { type: "text", value: "Explore our " },
    { type: "link", label: "Ottoman Beds", href: "/beds/ottoman-beds/" },
    { type: "text", value: " and " },
    {
      type: "link",
      label: "Windsor Bed",
      href: "/products/windsor-bed/?size=king#details",
    },
    { type: "text", value: " collections." },
  ]);
});

test("parseSafeInternalLinks blocks external URLs, protocol-relative paths, XSS schemes, and control chars", () => {
  const maliciousInputs = [
    "Click [External](https://evil.com/phish)",
    "Click [HTTP](http://evil.com)",
    "Click [ProtoRelative](//evil.com/path)",
    "Click [XSS](javascript:alert(1))",
    "Click [Email](mailto:test@example.com)",
    "Click [Control](/beds/\u0007evil/)",
    "Click [Backslash](/beds\\evil/)",
    "Click [Traversal](/beds/../admin/)",
  ];

  for (const sample of maliciousInputs) {
    const tokens = parseSafeInternalLinks(sample);
    assert.deepEqual(tokens, [{ type: "text", value: sample }]);
  }

  assert.equal(isSafeInternalPath("/beds/divan-beds/"), true);
  assert.equal(normalizeSafeInternalPath("/beds/divan-beds"), "/beds/divan-beds/");
  assert.equal(isSafeInternalPath("//evil.com"), false);
  assert.equal(isSafeInternalPath("javascript:alert(1)"), false);
  assert.equal(isSafeInternalPath("https://baileysfurniture.co.uk/beds/"), false);
  assert.equal(isSafeInternalPath("mailto:hello@example.com"), false);
});

test("stripInternalLinkMarkdown, parseInternalLinkTargets, and formatSlugTitleFromPath behave deterministically", () => {
  assert.equal(
    stripInternalLinkMarkdown(
      "Pair with our [luxury divan bases](/beds/divan-beds/) today.",
    ),
    "Pair with our luxury divan bases today.",
  );

  assert.deepEqual(
    parseInternalLinkTargets(
      "/beds/divan-beds | https://evil.com | /products/cambridge-bed/ | /beds/divan-beds/ | javascript:alert(1)",
    ),
    ["/beds/divan-beds/", "/products/cambridge-bed/"],
  );

  assert.equal(
    formatSlugTitleFromPath("/beds/ottoman-storage-beds/"),
    "Ottoman Storage Beds",
  );
  assert.equal(formatSlugTitleFromPath("/"), "Explore Collection");
});

test("parseProductFaqEntries supports Question :: Answer and legacy question-only lines", () => {
  const dbStored =
    "How long does delivery take? :: 7 to 14 working days nationwide. | Is assembly available? :: Yes, optional white-glove room assembly is available. | Legacy question without answer";

  const parsed = parseProductFaqEntries(dbStored);
  assert.deepEqual(parsed, [
    {
      question: "How long does delivery take?",
      answer: "7 to 14 working days nationwide.",
    },
    {
      question: "Is assembly available?",
      answer: "Yes, optional white-glove room assembly is available.",
    },
    {
      question: "Legacy question without answer",
      answer: "",
    },
  ]);

  const complete = filterCompleteProductFaqs(parsed);
  assert.equal(complete.length, 2);
  assert.equal(complete[0].question, "How long does delivery take?");
  assert.equal(complete[1].answer, "Yes, optional white-glove room assembly is available.");
});

test("validateProductDetailsInput validates internal_link_targets and preserves Question :: Answer FAQs", () => {
  const valid = validateProductDetailsInput(
    baseEditorPayload({
      internal_link_targets:
        "/beds/ottoman-beds\n/products/cambridge-bed/\n/beds/ottoman-beds/",
      faq_prompts:
        "How long is the warranty? :: 12-month UK manufacturing warranty.\nCan I pay Cash on Delivery? :: Yes, COD is supported on eligible UK postcodes.",
    }),
  );

  assert.equal(
    valid.internal_link_targets,
    "/beds/ottoman-beds/ | /products/cambridge-bed/",
  );
  assert.equal(
    valid.faq_prompts,
    "How long is the warranty? :: 12-month UK manufacturing warranty. | Can I pay Cash on Delivery? :: Yes, COD is supported on eligible UK postcodes.",
  );

  assert.throws(
    () =>
      normalizeInternalLinkTargetsInput("/beds/divan-beds/\nhttps://evil.com/"),
    /Invalid internal link target/,
  );
  assert.throws(
    () =>
      validateProductDetailsInput(
        baseEditorPayload({
          internal_link_targets: "javascript:alert(1)",
        }),
      ),
    /Invalid internal link target/,
  );
  assert.throws(
    () =>
      validateProductDetailsInput(
        baseEditorPayload({
          internal_link_targets: "//evil.com/path",
        }),
      ),
    /Invalid internal link target/,
  );
});

test("buildFaqPageJsonLd emits valid Schema.org FAQPage JSON-LD and omits empty lists", () => {
  assert.equal(buildFaqPageJsonLd([]), null);
  assert.equal(
    buildFaqPageJsonLd([{ question: "Legacy prompt only?", answer: "" }]),
    null,
  );

  const schema = buildFaqPageJsonLd([
    {
      question: "Can I view matching [Ottoman Beds](/beds/ottoman-beds/)?",
      answer:
        "Yes, browse all [Ottoman Beds](/beds/ottoman-beds/) with Cash on Delivery.",
    },
    {
      question: "Incomplete prompt?",
      answer: "   ",
    },
  ]);

  assert.deepEqual(schema, {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "Can I view matching Ottoman Beds?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Yes, browse all Ottoman Beds with Cash on Delivery.",
        },
      },
    ],
  });

  const serialized = serializeJsonLd(schema);
  assert.ok(serialized.includes('"@type":"FAQPage"'));
});

test("buildProductJsonLd and buildProductMetadataWithCanonical strip internal link markdown cleanly", () => {
  const productSchema = buildProductJsonLd(
    {
      name: "Windsor Bed",
      short_description: "Handcrafted alongside our [Divan Beds](/beds/divan-beds/).",
      from_price_pence: 49900,
      canonical_path: "/products/windsor-bed/",
      availability: "available",
    },
    "https://baileysfurniture.co.uk",
  );
  assert.equal(
    productSchema.description,
    "Handcrafted alongside our Divan Beds.",
  );

  const metadata = buildProductMetadataWithCanonical(
    {
      name: "Windsor Bed",
      h1: "Windsor Bed",
      seo_title: "Windsor Bed | Baileys Furniture",
      meta_description: "",
      short_description: "Explore [Luxury Mattresses](/beds/mattresses/) to complete your bed.",
    },
    "https://baileysfurniture.co.uk/products/windsor-bed/",
  );
  assert.equal(
    metadata.description,
    "Explore Luxury Mattresses to complete your bed.",
  );
});

test("filterInternalLinkOptions filters live across label, path, and kind", () => {
  const options = [
    { label: "Ottoman Beds", path: "/beds/ottoman-beds/", kind: "category" },
    { label: "Windsor Bed", path: "/products/windsor-bed/", kind: "product" },
    { label: "Corner Sofas", path: "/sofas/corner-sofas/", kind: "category" },
  ];

  assert.equal(filterInternalLinkOptions(options, "").length, 3);
  assert.deepEqual(
    filterInternalLinkOptions(options, "ottoman").map((o) => o.path),
    ["/beds/ottoman-beds/"],
  );
  assert.deepEqual(
    filterInternalLinkOptions(options, "windsor-bed").map((o) => o.label),
    ["Windsor Bed"],
  );
  assert.deepEqual(
    filterInternalLinkOptions(options, "category").map((o) => o.label),
    ["Ottoman Beds", "Corner Sofas"],
  );
});

test("applyInternalLinkToText wraps highlighted text in-place or inserts at cursor/end", () => {
  const target = { label: "Ottoman Beds", path: "/beds/ottoman-beds/" };
  const initial = "Explore our luxury ottoman storage beds crafted in the UK.";
  const phrase = "ottoman storage beds";
  const start = initial.indexOf(phrase);
  const end = start + phrase.length;

  const wrapped = applyInternalLinkToText(
    initial,
    { start, end, hasCursor: true },
    target,
  );
  assert.equal(
    wrapped.nextText,
    "Explore our luxury [ottoman storage beds](/beds/ottoman-beds/) crafted in the UK.",
  );
  assert.equal(
    wrapped.nextCursor,
    start + "[ottoman storage beds](/beds/ottoman-beds/)".length,
  );

  // Inserting at a specific cursor without highlight
  const atCursor = applyInternalLinkToText(
    "Pair with  for added storage.",
    { start: 10, end: 10, hasCursor: true },
    target,
  );
  assert.equal(
    atCursor.nextText,
    "Pair with [Ottoman Beds](/beds/ottoman-beds/) for added storage.",
  );
  assert.equal(
    atCursor.nextCursor,
    10 + "[Ottoman Beds](/beds/ottoman-beds/)".length,
  );

  // Inserting when textarea was never focused appends cleanly at the end
  const atEnd = applyInternalLinkToText(
    "Crafted in Yorkshire.",
    { start: 0, end: 0, hasCursor: false },
    target,
  );
  assert.equal(
    atEnd.nextText,
    "Crafted in Yorkshire. [Ottoman Beds](/beds/ottoman-beds/)",
  );
  assert.equal(atEnd.nextCursor, atEnd.nextText.length);
});

test("serializeProductFaqEntries round-trips cleanly with parseProductFaqEntries", () => {
  const entries = [
    {
      question: "How long does UK delivery take?",
      answer: "Most bespoke beds arrive within 7 to 14 working days.",
    },
    {
      question: "Legacy question without answer",
      answer: "",
    },
    {
      question: "   ",
      answer: "Ignored because question is empty",
    },
    {
      question: "Do you offer\nCash on Delivery?",
      answer: "Yes | across eligible UK postcodes.",
    },
  ];

  const serialized = serializeProductFaqEntries(entries);
  assert.equal(
    serialized,
    "How long does UK delivery take? :: Most bespoke beds arrive within 7 to 14 working days. | Legacy question without answer | Do you offer Cash on Delivery? :: Yes   across eligible UK postcodes.",
  );

  const reparsed = parseProductFaqEntries(serialized);
  assert.deepEqual(reparsed, [
    {
      question: "How long does UK delivery take?",
      answer: "Most bespoke beds arrive within 7 to 14 working days.",
    },
    {
      question: "Legacy question without answer",
      answer: "",
    },
    {
      question: "Do you offer Cash on Delivery?",
      answer: "Yes   across eligible UK postcodes.",
    },
  ]);

  assert.equal(serializeProductFaqEntries([]), "");
});


