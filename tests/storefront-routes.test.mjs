import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const routePaths = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "catalogue", "route-paths.ts"),
  ).href
);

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

const [categories, products] = await Promise.all([
  fixture("categories"),
  fixture("products"),
]);

test("all 52 public database category paths round-trip through route params", () => {
  const publicCategories = categories.filter(
    (category) =>
      category.route_status === "ACTIVE" && category.launch_indexable === true,
  );

  assert.equal(publicCategories.length, 52);
  for (const category of publicCategories) {
    const segments = routePaths.categoryPathToSegments(category.url_path);
    assert.ok(segments, category.url_path);
    assert.equal(
      routePaths.categorySegmentsToPath(segments),
      category.url_path,
    );
  }
});

test("the catch-all category route rejects reserved application roots", () => {
  for (const segment of [
    "api",
    "admin",
    "basket",
    "checkout",
    "faq",
    "favicon.ico",
    "forgot-password",
    "privacy-policy",
    "products",
    "reset-password",
    "returns",
    "robots.txt",
    "search",
    "sitemap.xml",
    "terms",
    "track-order",
    "_next",
  ]) {
    assert.equal(routePaths.categorySegmentsToPath([segment]), null);
  }
});

test("all 199 product paths match the database canonical product structure", () => {
  assert.equal(products.length, 199);
  assert.ok(
    products.every((product) =>
      routePaths.isCanonicalProductPath(product.canonical_path, product.slug),
    ),
  );
});

test("future category paths are not part of the public route set", () => {
  const publicPaths = new Set(
    categories
      .filter(
        (category) =>
          category.route_status === "ACTIVE" && category.launch_indexable === true,
      )
      .map((category) => category.url_path),
  );
  const futurePaths = categories
    .filter((category) => category.route_status === "FUTURE")
    .map((category) => category.url_path);

  assert.equal(futurePaths.length, 4);
  assert.ok(futurePaths.every((pathValue) => !publicPaths.has(pathValue)));
});

test("SEO infrastructure uses SITE_URL and database canonical paths", async () => {
  const [envExample, sitemapSource, categorySource, productSource] =
    await Promise.all([
      readFile(path.join(repositoryRoot, ".env.example"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "app", "sitemap.ts"), "utf8"),
      readFile(
        path.join(repositoryRoot, "src", "app", "[...categoryPath]", "page.tsx"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src", "app", "products", "[slug]", "page.tsx"),
        "utf8",
      ),
    ]);

  assert.match(envExample, /^SITE_URL=https:\/\/baileysfurniture\.co\.uk$/m);
  assert.match(sitemapSource, /route\.url_path/);
  assert.match(sitemapSource, /route\.canonical_path/);
  assert.match(categorySource, /category\.url_path !== urlPath/);
  assert.match(productSource, /isCanonicalProductPath/);
  assert.doesNotMatch(sitemapSource, /www\.baileysfurniture/);
});

test("brand info pages and clean header/footer contain no dead links or wishlist mock UI", async () => {
  const [footerSource, headerSource, accountSource, privacySource, termsSource, returnsSource, faqSource] =
    await Promise.all([
      readFile(path.join(repositoryRoot, "src", "components", "layout", "site-footer.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "components", "layout", "site-header.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "components", "account", "account-dashboard.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "app", "privacy-policy", "page.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "app", "terms", "page.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "app", "returns", "page.tsx"), "utf8"),
      readFile(path.join(repositoryRoot, "src", "app", "faq", "page.tsx"), "utf8"),
    ]);

  // Footer checks
  assert.match(footerSource, /\/returns\//);
  assert.match(footerSource, /\/faq\//);
  assert.match(footerSource, /\/privacy-policy\//);
  assert.match(footerSource, /\/terms\//);
  assert.doesNotMatch(footerSource, /0800/);
  assert.doesNotMatch(footerSource, /Cookie Preferences/);
  assert.doesNotMatch(footerSource, /Room of Choice Assembly Guide/);
  assert.doesNotMatch(footerSource, /Request Invitation/);
  assert.doesNotMatch(footerSource, /href="#"/);

  // Header & Account Wishlist checks
  assert.match(headerSource, /useWishlist/);
  assert.match(headerSource, /wishlistOpen/);
  assert.match(headerSource, /wishlistCount/);
  assert.match(accountSource, /useWishlist/);
  assert.match(accountSource, /wishlistOpen/);
  assert.match(accountSource, /wishlistCount/);

  // Info pages use InfoPageShell
  assert.match(privacySource, /InfoPageShell/);
  assert.match(termsSource, /InfoPageShell/);
  assert.match(returnsSource, /InfoPageShell/);
  assert.match(faqSource, /InfoPageShell/);
});

test("Batch 1 secondary page shells and account views match British Heritage Green visual tokens", async () => {
  const [
    infoShellSrc,
    authShellSrc,
    loginSrc,
    registerSrc,
    forgotSrc,
    resetSrc,
    accountDashboardSrc,
    accountOrdersSrc,
  ] = await Promise.all([
    readFile(path.join(repositoryRoot, "src", "components", "layout", "info-page-shell.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "auth", "auth-page-shell.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "login", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "register", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "forgot-password", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "reset-password", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "account", "account-dashboard.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "account", "orders", "page.tsx"), "utf8"),
  ]);

  assert.match(infoShellSrc, /bg-\[#192721\]/);
  assert.match(infoShellSrc, /border-\[#D5CEC2\]/);
  assert.match(infoShellSrc, /bg-\[#EFEAE0\]/);
  assert.match(infoShellSrc, /text-\[#D4AF63\]/);

  assert.match(authShellSrc, /bg-\[#192721\]/);
  assert.match(authShellSrc, /border-\[#D5CEC2\]/);
  assert.match(authShellSrc, /text-\[#D4AF63\]/);
  for (const authPage of [loginSrc, registerSrc, forgotSrc, resetSrc]) {
    assert.match(authPage, /AuthPageShell/);
  }

  assert.match(accountDashboardSrc, /bg-\[#192721\]/);
  assert.match(accountDashboardSrc, /border-\[#D5CEC2\]/);
  assert.match(accountDashboardSrc, /text-\[#141F1A\]/);
  assert.match(accountOrdersSrc, /bg-\[#192721\]/);
  assert.match(accountOrdersSrc, /border-\[#D5CEC2\]/);
  assert.match(accountOrdersSrc, /text-\[#141F1A\]/);
});

test("Batch 2 transactional routes (/track-order/, /basket/, /checkout/) use unified luxury tokens", async () => {
  const [
    trackPageSrc,
    trackingCardSrc,
    basketPageFileSrc,
    basketComponentSrc,
    checkoutPageSrc,
    guestCheckoutSrc,
    stripeFormSrc,
    globalsCssSrc,
  ] = await Promise.all([
    readFile(path.join(repositoryRoot, "src", "app", "track-order", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "orders", "order-tracking-card.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "basket", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "basket", "basket-page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "checkout", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "checkout", "guest-checkout.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "checkout", "StripePaymentForm.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "globals.css"), "utf8"),
  ]);

  for (const pageSrc of [trackPageSrc, basketPageFileSrc, checkoutPageSrc]) {
    assert.match(pageSrc, /bg-\[#192721\]/);
    assert.match(pageSrc, /text-\[#D4AF63\]/);
    assert.doesNotMatch(pageSrc, /bg-\[#faf9f6\]/);
  }

  for (const componentSrc of [trackingCardSrc, basketComponentSrc, guestCheckoutSrc, stripeFormSrc]) {
    assert.match(componentSrc, /border-\[#D5CEC2\]/);
    assert.match(componentSrc, /bg-\[#192721\]/);
    assert.match(componentSrc, /text-\[#141F1A\]/);
  }

  assert.match(globalsCssSrc, /border-\[#D5CEC2\]/);
  assert.match(globalsCssSrc, /focus:border-\[#192721\]/);
});

test("Batch 3 catalogue discovery (/search/, categories, PDP) uses unified luxury tokens and shared ProductCard", async () => {
  const [
    searchSrc,
    categorySrc,
    sortBarSrc,
    filterSidebarSrc,
    pdpSrc,
  ] = await Promise.all([
    readFile(path.join(repositoryRoot, "src", "app", "search", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "[...categoryPath]", "page.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "catalogue", "category-sort-bar.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "components", "catalogue", "category-filter-sidebar.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src", "app", "products", "[slug]", "page.tsx"), "utf8"),
  ]);

  assert.match(searchSrc, /bg-\[#192721\]/);
  assert.match(searchSrc, /text-\[#D4AF63\]/);
  assert.match(searchSrc, /<ProductCard/);
  assert.match(searchSrc, /border-\[#D5CEC2\]/);
  assert.match(searchSrc, /bg-\[#EFEAE0\]/);

  assert.match(categorySrc, /border-t border-\[#D8D0C2\] bg-\[#EFEAE0\]/);
  assert.match(categorySrc, /text-\[#9A7B3E\]/);
  assert.match(categorySrc, /text-\[#141F1A\]/);

  for (const catalogueFile of [sortBarSrc, filterSidebarSrc, pdpSrc]) {
    assert.match(catalogueFile, /border-\[#D5CEC2\]/);
    assert.match(catalogueFile, /text-\[#141F1A\]/);
    assert.match(catalogueFile, /text-\[#9A7B3E\]/);
    assert.doesNotMatch(catalogueFile, /border-\[#EAE3D6\]/);
  }
});
