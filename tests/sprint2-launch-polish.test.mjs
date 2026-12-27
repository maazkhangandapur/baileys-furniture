import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

test("manifest returns Baileys Furniture Web App Manifest with British Heritage colours", async () => {
  const manifestModule = await import(
    pathToFileURL(path.join(repositoryRoot, "src/app/manifest.ts")).href
  );
  const result = manifestModule.default();

  assert.equal(result.name, "Baileys Furniture");
  assert.equal(result.short_name, "Baileys");
  assert.equal(result.theme_color, "#1A1816");
  assert.equal(result.background_color, "#FAF7F2");
  assert.equal(result.display, "standalone");
  assert.equal(result.start_url, "/");
  assert.ok(Array.isArray(result.icons) && result.icons.length >= 2);
});

test("branded icon, apple-icon, and opengraph-image files export expected Next.js metadata", async () => {
  const [iconSource, appleIconSource, ogSource] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/app/icon.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/apple-icon.tsx"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/opengraph-image.tsx"), "utf8"),
  ]);

  assert.match(iconSource, /ImageResponse/);
  assert.match(iconSource, /width:\s*32/);
  assert.match(iconSource, /height:\s*32/);
  assert.match(iconSource, /#1A1816/);
  assert.match(iconSource, /#FAF7F2/);
  assert.match(iconSource, /#8C5E35/);

  assert.match(appleIconSource, /ImageResponse/);
  assert.match(appleIconSource, /width:\s*180/);
  assert.match(appleIconSource, /height:\s*180/);
  assert.match(appleIconSource, /#1A1816/);

  assert.match(ogSource, /ImageResponse/);
  assert.match(ogSource, /width:\s*1200/);
  assert.match(ogSource, /height:\s*630/);
  assert.match(ogSource, /BRITISH CRAFTED LIVING/);
});

test("SiteFooter hides on /admin routes and removes public Store Administration link", async () => {
  const footerSource = await readFile(
    path.join(repositoryRoot, "src/components/layout/site-footer.tsx"),
    "utf8",
  );

  assert.match(footerSource, /usePathname/);
  assert.match(footerSource, /pathname\?\.startsWith\("\/admin"\)/);
  assert.doesNotMatch(footerSource, /Store Administration/);
  assert.doesNotMatch(footerSource, /\/admin\/orders\//);
});

test("store owner new-order alert email is templated, fail-soft, documented, and wired into /api/orders", async () => {
  const [templateSource, dispatcherSource, ordersRouteSource, envExample] =
    await Promise.all([
      readFile(
        path.join(repositoryRoot, "src/lib/email/templates/admin-order-alert.tsx"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src/lib/email/dispatcher.ts"),
        "utf8",
      ),
      readFile(
        path.join(repositoryRoot, "src/app/api/orders/route.ts"),
        "utf8",
      ),
      readFile(path.join(repositoryRoot, ".env.example"), "utf8"),
    ]);

  assert.match(templateSource, /export function AdminOrderAlertEmail/);
  assert.match(templateSource, /\/admin\/orders\//);
  assert.match(templateSource, /order\.deliveryPostcode/);
  assert.match(templateSource, /order\.customerFullName/);
  assert.match(templateSource, /order\.orderPaymentTotalPence/);

  assert.match(
    dispatcherSource,
    /export async function sendAdminOrderNotificationEmail/,
  );
  assert.match(dispatcherSource, /ADMIN_ORDER_NOTIFICATION_EMAIL/);
  assert.match(dispatcherSource, /OWNER_EMAIL/);

  assert.match(ordersRouteSource, /sendAdminOrderNotificationEmail/);
  assert.match(ordersRouteSource, /void sendAdminOrderNotificationEmail/);
  assert.doesNotMatch(ordersRouteSource, /console\.(log|info|warn|error)/);

  assert.match(envExample, /^ADMIN_ORDER_NOTIFICATION_EMAIL=$/m);
});

test("robots.ts disallows private routes and sitemap.ts includes info pages", async () => {
  const [robotsSource, sitemapSource] = await Promise.all([
    readFile(path.join(repositoryRoot, "src/app/robots.ts"), "utf8"),
    readFile(path.join(repositoryRoot, "src/app/sitemap.ts"), "utf8"),
  ]);

  for (const disallowed of [
    "/admin/",
    "/account/",
    "/checkout/",
    "/basket/",
    "/track-order/",
    "/api/",
  ]) {
    assert.ok(robotsSource.includes(`"${disallowed}"`));
  }

  for (const infoRoute of [
    "/faq/",
    "/returns/",
    "/privacy-policy/",
    "/terms/",
  ]) {
    assert.ok(sitemapSource.includes(`"${infoRoute}"`));
  }
  assert.match(sitemapSource, /priority:\s*0\.5/);
});
