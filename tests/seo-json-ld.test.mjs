import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const jsonLdModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "seo", "json-ld.ts"),
  ).href
);

const {
  DEFAULT_SITE_URL,
  resolveSiteUrl,
  serializeJsonLd,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  buildBreadcrumbJsonLd,
  mapProductAvailability,
  buildProductJsonLd,
} = jsonLdModule;

test("DEFAULT_SITE_URL and resolveSiteUrl default cleanly", () => {
  assert.equal(DEFAULT_SITE_URL, "https://baileysfurniture.co.uk");
  assert.equal(resolveSiteUrl(), "https://baileysfurniture.co.uk");
  assert.equal(resolveSiteUrl(undefined), "https://baileysfurniture.co.uk");
  assert.equal(resolveSiteUrl(""), "https://baileysfurniture.co.uk");
  assert.equal(resolveSiteUrl("   "), "https://baileysfurniture.co.uk");
  assert.equal(resolveSiteUrl("invalid-url"), "https://baileysfurniture.co.uk");
  assert.equal(
    resolveSiteUrl("https://staging.baileysfurniture.co.uk/"),
    "https://staging.baileysfurniture.co.uk",
  );
  assert.equal(
    resolveSiteUrl("https://example.com/some/path?query=1"),
    "https://example.com",
  );
});

test("serializeJsonLd escapes '<' to '\\u003c' preventing script-injection/XSS", () => {
  const maliciousPayload = {
    title: "Heritage Bed",
    content: "</script><script>alert('xss')</script>",
    htmlTag: "<img src=x onerror=alert(1)>",
  };

  const serialized = serializeJsonLd(maliciousPayload);

  // Must not contain any unescaped '<'
  assert.doesNotMatch(serialized, /</);
  assert.match(serialized, /\\u003c\/script>/);
  assert.match(serialized, /\\u003cscript>/);
  assert.match(serialized, /\\u003cimg/);

  // Must safely round-trip back through JSON.parse
  const parsed = JSON.parse(serialized);
  assert.equal(parsed.title, "Heritage Bed");
  assert.equal(parsed.content, "</script><script>alert('xss')</script>");
  assert.equal(parsed.htmlTag, "<img src=x onerror=alert(1)>");
});

test("buildOrganizationJsonLd creates valid Organization schema", () => {
  const org = buildOrganizationJsonLd("https://baileysfurniture.co.uk/");

  assert.equal(org["@context"], "https://schema.org");
  assert.equal(org["@type"], "Organization");
  assert.equal(org.name, "Baileys Furniture");
  assert.equal(org.url, "https://baileysfurniture.co.uk");
  assert.deepEqual(org.contactPoint, {
    "@type": "ContactPoint",
    contactType: "customer service",
    email: "support@baileysfurniture.co.uk",
  });
});

test("buildWebsiteJsonLd creates valid WebSite schema with SearchAction target", () => {
  const website = buildWebsiteJsonLd("https://baileysfurniture.co.uk");

  assert.equal(website["@context"], "https://schema.org");
  assert.equal(website["@type"], "WebSite");
  assert.equal(website.name, "Baileys Furniture");
  assert.equal(website.url, "https://baileysfurniture.co.uk");
  assert.equal(website.potentialAction["@type"], "SearchAction");
  assert.equal(
    website.potentialAction.target,
    "https://baileysfurniture.co.uk/search/?q={search_term_string}",
  );
  assert.equal(
    website.potentialAction["query-input"],
    "required name=search_term_string",
  );
});

test("buildBreadcrumbJsonLd produces 1-indexed ListItems with absolute URLs", () => {
  const items = [
    { name: "Home", path: "/" },
    { name: "Beds", path: "/beds/" },
    { name: "Divan Beds", path: "/beds/divan-beds/" },
    { name: "Oxford Divan Bed", path: "/beds/oxford-divan-bed/" },
  ];

  const breadcrumbs = buildBreadcrumbJsonLd(items, "https://baileysfurniture.co.uk");

  assert.equal(breadcrumbs["@context"], "https://schema.org");
  assert.equal(breadcrumbs["@type"], "BreadcrumbList");
  assert.equal(breadcrumbs.itemListElement.length, 4);

  // Position 1: Home
  assert.deepEqual(breadcrumbs.itemListElement[0], {
    "@type": "ListItem",
    position: 1,
    name: "Home",
    item: "https://baileysfurniture.co.uk/",
  });

  // Position 2: Beds
  assert.deepEqual(breadcrumbs.itemListElement[1], {
    "@type": "ListItem",
    position: 2,
    name: "Beds",
    item: "https://baileysfurniture.co.uk/beds/",
  });

  // Position 3: Divan Beds
  assert.deepEqual(breadcrumbs.itemListElement[2], {
    "@type": "ListItem",
    position: 3,
    name: "Divan Beds",
    item: "https://baileysfurniture.co.uk/beds/divan-beds/",
  });

  // Position 4: Oxford Divan Bed
  assert.deepEqual(breadcrumbs.itemListElement[3], {
    "@type": "ListItem",
    position: 4,
    name: "Oxford Divan Bed",
    item: "https://baileysfurniture.co.uk/beds/oxford-divan-bed/",
  });
});

test("buildBreadcrumbJsonLd accepts label/href breadcrumb formats and normalizes paths", () => {
  const items = [
    { label: "Home", href: "/" },
    { label: "Mattresses", href: "mattresses/" },
    { label: "Pocket Sprung", href: "https://baileysfurniture.co.uk/mattresses/pocket-sprung/" },
  ];

  const breadcrumbs = buildBreadcrumbJsonLd(items, "https://baileysfurniture.co.uk/");

  assert.equal(breadcrumbs.itemListElement[0].position, 1);
  assert.equal(breadcrumbs.itemListElement[0].name, "Home");
  assert.equal(breadcrumbs.itemListElement[0].item, "https://baileysfurniture.co.uk/");

  assert.equal(breadcrumbs.itemListElement[1].position, 2);
  assert.equal(breadcrumbs.itemListElement[1].name, "Mattresses");
  assert.equal(breadcrumbs.itemListElement[1].item, "https://baileysfurniture.co.uk/mattresses/");

  assert.equal(breadcrumbs.itemListElement[2].position, 3);
  assert.equal(breadcrumbs.itemListElement[2].name, "Pocket Sprung");
  assert.equal(
    breadcrumbs.itemListElement[2].item,
    "https://baileysfurniture.co.uk/mattresses/pocket-sprung/",
  );
});

test("mapProductAvailability maps stock states cleanly", () => {
  assert.equal(mapProductAvailability("available"), "https://schema.org/InStock");
  assert.equal(mapProductAvailability("in_stock"), "https://schema.org/InStock");
  assert.equal(mapProductAvailability("InStock"), "https://schema.org/InStock");
  assert.equal(mapProductAvailability(true), "https://schema.org/InStock");
  assert.equal(mapProductAvailability(), "https://schema.org/InStock");
  assert.equal(mapProductAvailability(null), "https://schema.org/InStock");

  assert.equal(mapProductAvailability("out_of_stock"), "https://schema.org/OutOfStock");
  assert.equal(mapProductAvailability("OutOfStock"), "https://schema.org/OutOfStock");
  assert.equal(mapProductAvailability(false), "https://schema.org/OutOfStock");
});

test("buildProductJsonLd formats GBP prices from pence to pounds and maps offers", () => {
  const product = {
    name: "Heritage Chesterfield Bed",
    meta_description: "A handcrafted Chesterfield bed made with British heritage materials.",
    from_price_pence: 49900,
    availability: "available",
    canonical_path: "/beds/heritage-chesterfield-bed/",
    product_code: "BF-P001",
  };

  const jsonLd = buildProductJsonLd(product, "https://baileysfurniture.co.uk");

  assert.equal(jsonLd["@context"], "https://schema.org");
  assert.equal(jsonLd["@type"], "Product");
  assert.equal(jsonLd.name, "Heritage Chesterfield Bed");
  assert.equal(
    jsonLd.description,
    "A handcrafted Chesterfield bed made with British heritage materials.",
  );
  assert.deepEqual(jsonLd.brand, {
    "@type": "Brand",
    name: "Baileys Furniture",
  });
  assert.equal(
    jsonLd.url,
    "https://baileysfurniture.co.uk/beds/heritage-chesterfield-bed/",
  );
  assert.equal(jsonLd.sku, "BF-P001");

  assert.deepEqual(jsonLd.offers, {
    "@type": "Offer",
    price: "499.00",
    priceCurrency: "GBP",
    availability: "https://schema.org/InStock",
    url: "https://baileysfurniture.co.uk/beds/heritage-chesterfield-bed/",
  });
});

test("buildProductJsonLd handles odd pence prices, out-of-stock, and nested detail structures", () => {
  // Odd price and out of stock
  const productOutOfStock = {
    name: "Ottoman Storage Bed",
    short_description: "Spacious under-bed storage.",
    from_price_pence: 34999,
    availability: "out_of_stock",
    canonical_path: "/beds/ottoman-storage-bed/",
  };

  const result1 = buildProductJsonLd(productOutOfStock, "https://baileysfurniture.co.uk/");
  assert.equal(result1.offers.price, "349.99");
  assert.equal(result1.offers.priceCurrency, "GBP");
  assert.equal(result1.offers.availability, "https://schema.org/OutOfStock");

  // Zero pence price
  const zeroPrice = {
    name: "Fabric Swatch Sample",
    from_price_pence: 0,
    canonical_path: "/samples/fabric-swatch/",
  };
  const result2 = buildProductJsonLd(zeroPrice, "https://baileysfurniture.co.uk");
  assert.equal(result2.offers.price, "0.00");

  // Nested structure ({ product: ProductRow })
  const nestedDetail = {
    product: {
      name: "Sloane Wing Bed",
      meta_description: "Classic winged headboard.",
      from_price_pence: 52050,
      availability: "available",
      canonical_path: "/beds/sloane-wing-bed/",
      product_code: "BF-P042",
    },
  };
  const result3 = buildProductJsonLd(nestedDetail, "https://baileysfurniture.co.uk");
  assert.equal(result3.name, "Sloane Wing Bed");
  assert.equal(result3.offers.price, "520.50");
  assert.equal(result3.sku, "BF-P042");
});

test("storefront pages embed JSON-LD script blocks correctly", async () => {
  const [homeSource, categorySource, productSource] = await Promise.all([
    readFile(path.join(repositoryRoot, "src", "app", "page.tsx"), "utf8"),
    readFile(
      path.join(repositoryRoot, "src", "app", "[...categoryPath]", "page.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "products", "[slug]", "page.tsx"),
      "utf8",
    ),
  ]);

  // Home Page
  assert.match(homeSource, /buildOrganizationJsonLd/);
  assert.match(homeSource, /buildWebsiteJsonLd/);
  assert.match(homeSource, /type="application\/ld\+json"/);
  assert.match(homeSource, /serializeJsonLd\(organizationJsonLd\)/);
  assert.match(homeSource, /serializeJsonLd\(websiteJsonLd\)/);

  // Category Page
  assert.match(categorySource, /buildBreadcrumbJsonLd/);
  assert.match(categorySource, /type="application\/ld\+json"/);
  assert.match(categorySource, /serializeJsonLd\(breadcrumbJsonLd\)/);

  // Product Page
  assert.match(productSource, /buildProductJsonLd/);
  assert.match(productSource, /buildBreadcrumbJsonLd/);
  assert.match(productSource, /type="application\/ld\+json"/);
  assert.match(productSource, /serializeJsonLd\(productJsonLd\)/);
  assert.match(productSource, /serializeJsonLd\(breadcrumbJsonLd\)/);
});
