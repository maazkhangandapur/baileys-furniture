import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const baseUrl = (process.env.STOREFRONT_BASE_URL ?? "http://127.0.0.1:3106").replace(
  /\/$/,
  "",
);
const canonicalOrigin = "https://baileysfurniture.co.uk";

async function fixture(name) {
  return JSON.parse(
    await readFile(
      path.join(
        repositoryRoot,
        "data",
        "generated",
        "catalogue-import-v1",
        `${name}.json`,
      ),
      "utf8",
    ),
  );
}

async function request(pathname) {
  const response = await fetch(`${baseUrl}${pathname}`, { redirect: "manual" });
  return { response, body: await response.text() };
}

const [categories, products] = await Promise.all([
  fixture("categories"),
  fixture("products"),
]);
const publicCategories = categories.filter(
  (category) =>
    category.route_status === "ACTIVE" &&
    category.launch_indexable === true &&
    category.include_in_sitemap === true,
);
const bfP041 = products.find((product) => product.product_code === "BF-P041");
assert.ok(bfP041);

const checks = [];
function check(name, assertion) {
  assertion();
  checks.push({ name, status: "passed" });
}

const [category, nestedCategory, product, sitemap, robots] = await Promise.all([
  request("/beds/"),
  request("/beds/divan-beds/"),
  request(bfP041.canonical_path),
  request("/sitemap.xml"),
  request("/robots.txt"),
]);

check("root category route and absolute canonical", () => {
  assert.equal(category.response.status, 200);
  assert.match(category.body, /aria-label="Breadcrumb"/);
  assert.equal(category.body.match(/rel="canonical"/g)?.length, 1);
  assert.ok(
    category.body.includes(
      `rel="canonical" href="${canonicalOrigin}/beds/"`,
    ),
  );
  assert.ok(
    category.body.includes(
      `property="og:url" content="${canonicalOrigin}/beds/"`,
    ),
  );
});

check("nested category route", () => {
  assert.equal(nestedCategory.response.status, 200);
  assert.ok(nestedCategory.body.includes("Divan Beds"));
  assert.ok(nestedCategory.body.includes("/products/"));
});

check("product route, metadata, and reviewed BF-P041 configuration", () => {
  assert.equal(product.response.status, 200);
  assert.equal(product.body.match(/rel="canonical"/g)?.length, 1);
  assert.ok(
    product.body.includes(
      `rel="canonical" href="${canonicalOrigin}${bfP041.canonical_path}"`,
    ),
  );
  assert.ok(
    product.body.includes(
      `property="og:url" content="${canonicalOrigin}${bfP041.canonical_path}"`,
    ),
  );
  assert.ok(!product.body.includes("£230.00"));
});

const locValues = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
  (match) => match[1],
);
const expectedSitemapUrls = new Set([
  `${canonicalOrigin}/`,
  ...publicCategories.map((categoryRow) =>
    `${canonicalOrigin}${categoryRow.url_path}`
  ),
  ...products.map((productRow) =>
    `${canonicalOrigin}${productRow.canonical_path}`
  ),
]);

check("sitemap exactly matches public database canonical routes", () => {
  assert.equal(sitemap.response.status, 200);
  assert.equal(locValues.length, expectedSitemapUrls.size);
  assert.equal(new Set(locValues).size, locValues.length);
  assert.deepEqual(new Set(locValues), expectedSitemapUrls);
  assert.ok(locValues.every((url) => !url.startsWith("https://www.")));
});

check("robots references the canonical sitemap and host", () => {
  assert.equal(robots.response.status, 200);
  assert.match(
    robots.body,
    /Sitemap: https:\/\/baileysfurniture\.co\.uk\/sitemap\.xml/,
  );
  assert.match(robots.body, /Host: https:\/\/baileysfurniture\.co\.uk/);
});

const [futureCategory, missingCategory, missingProduct, reservedProducts] =
  await Promise.all([
    request("/sofa-beds/corner-sofa-beds/"),
    request("/not-a-catalogue-category/"),
    request("/products/not-a-real-product/"),
    request("/products/"),
  ]);

check("future, missing, and reserved routes return not found", () => {
  assert.equal(futureCategory.response.status, 404);
  assert.equal(missingCategory.response.status, 404);
  assert.equal(missingProduct.response.status, 404);
  assert.equal(reservedProducts.response.status, 404);
});

process.stdout.write(
  `${JSON.stringify(
    {
      status: "passed",
      checks,
      summary: {
        sitemapUrls: locValues.length,
        publicCategoryUrls: publicCategories.length,
        publicProductUrls: products.length,
        canonicalOrigin,
      },
    },
    null,
    2,
  )}\n`,
);
