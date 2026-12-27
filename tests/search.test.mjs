import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  filterProductsBySearch,
  matchesProductSearch,
} from "../src/lib/catalogue/search.ts";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

async function loadFixture(name) {
  const filePath = path.join(
    repositoryRoot,
    "data",
    "generated",
    "catalogue-import-v1",
    `${name}.json`,
  );
  return JSON.parse(await readFile(filePath, "utf8"));
}

const mockProduct = {
  id: "00000000-0000-4000-8000-000000000001",
  product_code: "BF-P020",
  section: "Beds",
  subcategory_collection: "Ottoman Divan Beds",
  name: "Highgrove Luxury Ottoman Bed",
  slug: "highgrove-luxury-ottoman-bed",
  canonical_path: "/beds/ottoman-divan-beds/highgrove-luxury-ottoman-bed/",
  short_description: "Handcrafted British ottoman bed with gas-lift storage.",
  full_description: "Crafted with premium materials and reinforced hardwood framing.",
  primary_keyword: "luxury ottoman bed",
  secondary_keywords: "storage bed divan",
  from_price_pence: 49900,
  cod_eligible: true,
  availability: "in_stock",
};

test("matchesProductSearch matches product title case-insensitively", () => {
  assert.equal(matchesProductSearch(mockProduct, "highgrove"), true);
  assert.equal(matchesProductSearch(mockProduct, "HIGHGROVE"), true);
  assert.equal(matchesProductSearch(mockProduct, "Luxury Ottoman"), true);
});

test("matchesProductSearch matches slug, category, and subcategory", () => {
  assert.equal(matchesProductSearch(mockProduct, "highgrove-luxury"), true);
  assert.equal(matchesProductSearch(mockProduct, "Beds"), true);
  assert.equal(matchesProductSearch(mockProduct, "beds"), true);
  assert.equal(matchesProductSearch(mockProduct, "ottoman divan"), true);
});

test("matchesProductSearch matches description and keywords", () => {
  assert.equal(matchesProductSearch(mockProduct, "gas-lift"), true);
  assert.equal(matchesProductSearch(mockProduct, "hardwood"), true);
  assert.equal(matchesProductSearch(mockProduct, "storage bed"), true);
});

test("matchesProductSearch supports multi-word terms across different fields", () => {
  // "highgrove" (title) + "beds" (section)
  assert.equal(matchesProductSearch(mockProduct, "highgrove beds"), true);
  // "luxury" (title) + "hardwood" (description)
  assert.equal(matchesProductSearch(mockProduct, "luxury hardwood"), true);
});

test("matchesProductSearch rejects non-matching queries, empty strings, and whitespace", () => {
  assert.equal(matchesProductSearch(mockProduct, "aeroplane"), false);
  assert.equal(matchesProductSearch(mockProduct, "dining table"), false);
  assert.equal(matchesProductSearch(mockProduct, ""), false);
  assert.equal(matchesProductSearch(mockProduct, "   "), false);
});

test("filterProductsBySearch filters catalogue product fixtures accurately", async () => {
  const products = await loadFixture("products");
  assert.equal(products.length, 199, "Expected 199 catalogue products");

  // Filter for mattresses
  const mattresses = filterProductsBySearch(products, "mattress");
  assert.ok(mattresses.length > 0, "Should find mattress products");
  assert.ok(
    mattresses.every((p) =>
      matchesProductSearch(p, "mattress"),
    ),
  );

  // Filter for divan
  const divans = filterProductsBySearch(products, "divan");
  assert.ok(divans.length > 0, "Should find divan products");

  // Filter with no query returns empty array
  assert.deepEqual(filterProductsBySearch(products, ""), []);
  assert.deepEqual(filterProductsBySearch(products, "   "), []);

  // Filter with nonexistent term returns empty array
  assert.deepEqual(filterProductsBySearch(products, "nonexistent-widget-xyz"), []);
});

test("site-header.tsx routes search form submission to /search/?q=", async () => {
  const headerSource = await readFile(
    path.join(repositoryRoot, "src", "components", "layout", "site-header.tsx"),
    "utf8",
  );

  assert.match(
    headerSource,
    /\/search\/\?q=\$\{encodeURIComponent\(searchQuery\.trim\(\)\)\}/,
    "Header must redirect search to /search/?q=",
  );
  assert.doesNotMatch(
    headerSource,
    /\/beds\/\?q=/,
    "Header must no longer redirect search to /beds/?q=",
  );
});

test("search page source meets metadata, searchParams and British Heritage specifications", async () => {
  const searchPageSource = await readFile(
    path.join(repositoryRoot, "src", "app", "search", "page.tsx"),
    "utf8",
  );

  assert.match(searchPageSource, /searchParams:\s*Promise<\{\s*q\?:/);
  assert.match(searchPageSource, /robots:\s*\{\s*index:\s*false,\s*follow:\s*true\s*\}/);
  assert.match(searchPageSource, /action="\/search\/"/);
  assert.match(searchPageSource, /#FAF7F2/);
  assert.match(searchPageSource, /#192721/);
  assert.match(searchPageSource, /#9A7B3E/);
  assert.match(searchPageSource, /#141F1A/);
  assert.match(searchPageSource, /Beds/);
  assert.match(searchPageSource, /Mattresses/);
  assert.match(searchPageSource, /Wardrobes/);
  assert.match(searchPageSource, /Sofas/);
});
