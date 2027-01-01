import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const legalModule = await import(
  pathToFileURL(path.join(repositoryRoot, "src", "config", "legal.ts")).href
);
const infoMetaModule = await import(
  pathToFileURL(
    path.join(repositoryRoot, "src", "lib", "seo", "info-page-metadata.ts"),
  ).href
);

const {
  hasConfirmedCompanyNumber,
  hasStreetRegisteredAddress,
  UK_LEGAL_CONFIG,
} = legalModule;
const { buildInfoPageMetadata } = infoMetaModule;

test("UK_LEGAL_CONFIG exports verified Baileys Furniture Ltd company, phone, and WhatsApp details", () => {
  assert.equal(UK_LEGAL_CONFIG.tradingName, "Baileys Furniture");
  assert.equal(UK_LEGAL_CONFIG.legalEntityName, "Baileys Furniture Ltd");
  assert.equal(UK_LEGAL_CONFIG.companyNumber, "13690145");
  assert.equal(UK_LEGAL_CONFIG.registeredAddress, "United Kingdom");
  assert.doesNotMatch(UK_LEGAL_CONFIG.registeredAddress, /confirm registered/i);
  assert.equal(UK_LEGAL_CONFIG.supportPhoneDisplay, "+44 20 8129 4725");
  assert.equal(UK_LEGAL_CONFIG.supportPhoneHref, "tel:+442081294725");
  assert.equal(UK_LEGAL_CONFIG.whatsappHref, "https://wa.me/442081294725");
  assert.equal(UK_LEGAL_CONFIG.supportEmail, "support@baileysfurniture.co.uk");
  assert.equal(UK_LEGAL_CONFIG.governingLaw, "England and Wales");

  assert.equal(hasConfirmedCompanyNumber(UK_LEGAL_CONFIG.companyNumber), true);
  assert.equal(hasConfirmedCompanyNumber(null), false);
  assert.equal(hasConfirmedCompanyNumber(""), false);
  assert.equal(
    hasConfirmedCompanyNumber("Pending Companies House confirmation"),
    false,
  );
  assert.equal(hasConfirmedCompanyNumber("TODO: 12345678"), false);

  assert.equal(hasStreetRegisteredAddress("United Kingdom"), false);
  assert.equal(hasStreetRegisteredAddress("10 Downing Street, London"), true);
});

test("buildInfoPageMetadata builds trailing-slash canonical URL and OpenGraph metadata", () => {
  const meta = buildInfoPageMetadata({
    title: "Privacy Policy | Baileys Furniture",
    description: "UK GDPR policy.",
    path: "/privacy-policy/",
  });

  assert.equal(meta.title, "Privacy Policy | Baileys Furniture");
  assert.equal(meta.description, "UK GDPR policy.");
  assert.ok(String(meta.alternates?.canonical).endsWith("/privacy-policy/"));
  assert.equal(meta.openGraph?.title, "Privacy Policy | Baileys Furniture");
  assert.ok(String(meta.openGraph?.url).endsWith("/privacy-policy/"));
});

test("all 4 UK legal & info pages exist with canonical metadata, compliance copy, and FAQPage JSON-LD", async () => {
  const [privacySrc, termsSrc, returnsSrc, faqSrc] = await Promise.all([
    readFile(
      path.join(repositoryRoot, "src", "app", "privacy-policy", "page.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "terms", "page.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "returns", "page.tsx"),
      "utf8",
    ),
    readFile(
      path.join(repositoryRoot, "src", "app", "faq", "page.tsx"),
      "utf8",
    ),
  ]);

  const pages = [
    { path: "/privacy-policy/", src: privacySrc },
    { path: "/terms/", src: termsSrc },
    { path: "/returns/", src: returnsSrc },
    { path: "/faq/", src: faqSrc },
  ];

  for (const page of pages) {
    assert.ok(
      !page.src.includes("Content to be provided"),
      `${page.path} must not contain placeholder text`,
    );
    assert.doesNotMatch(page.src, /gumtree/i);
    assert.doesNotMatch(page.src, /href="\/support\/?"/);
    assert.match(page.src, /export const metadata: Metadata = buildInfoPageMetadata/);
    assert.ok(
      page.src.includes(`path: "${page.path}"`),
      `${page.path} must configure trailing-slash canonical path`,
    );
    assert.match(page.src, /InfoPageShell/);
  }

  // UK GDPR & processors coverage
  assert.match(privacySrc, /UK GDPR/);
  assert.match(privacySrc, /Data Protection Act 2018/);
  assert.match(privacySrc, /Stripe/);
  assert.match(privacySrc, /Supabase/);
  assert.match(privacySrc, /Resend/);
  assert.match(privacySrc, /Cloudflare Turnstile/);
  assert.match(privacySrc, /__Host-bf-order-session/);
  assert.match(privacySrc, /Information Commissioner/);

  // UK Terms & Conditions coverage
  assert.match(termsSrc, /Consumer Rights Act 2015/);
  assert.match(termsSrc, /Stripe Card &amp; Digital Wallets/);
  assert.match(termsSrc, /1:00 PM/);
  assert.match(termsSrc, /11:00 PM/);
  assert.match(termsSrc, /1-hour same-day ETA/);
  assert.match(termsSrc, /30-minute driver arrival call/);
  assert.match(termsSrc, /2-year manufacturing warranty/);
  assert.match(termsSrc, /UK_LEGAL_CONFIG\.governingLaw/);

  // UK Returns & Refunds coverage
  assert.match(returnsSrc, /14 calendar days/);
  assert.match(returnsSrc, /Consumer Contracts .*Regulations 2013/);
  assert.match(returnsSrc, /original protective packaging/);
  assert.match(returnsSrc, /\/track-order\//);
  assert.match(returnsSrc, /Stripe/);
  assert.match(returnsSrc, /UK_LEGAL_CONFIG\.supportPhoneDisplay/);

  // FAQ accordions + FAQPage JSON-LD
  assert.match(faqSrc, /buildFaqPageJsonLd/);
  assert.match(faqSrc, /serializeJsonLd/);
  assert.match(faqSrc, /<details/);
  assert.match(faqSrc, /<summary/);
  assert.match(faqSrc, /3ft .* 6ft3/);
  assert.match(faqSrc, /4ft .* 6ft3/);
  assert.match(faqSrc, /4ft6 .* 6ft3/);
  assert.match(faqSrc, /5ft .* 6ft6/);
  assert.match(faqSrc, /2-year manufacturing warranty/);
  assert.match(faqSrc, /\/track-order\//);
  assert.match(faqSrc, /\/returns\//);
});

test("SiteFooter and sitemap.ts include all 4 policy routes, company number 13690145, and UK phone disclosure", async () => {
  const [footerSrc, sitemapSrc] = await Promise.all([
    readFile(
      path.join(
        repositoryRoot,
        "src",
        "components",
        "layout",
        "site-footer.tsx",
      ),
      "utf8",
    ),
    readFile(path.join(repositoryRoot, "src", "app", "sitemap.ts"), "utf8"),
  ]);

  for (const route of [
    "/privacy-policy/",
    "/terms/",
    "/returns/",
    "/faq/",
  ]) {
    assert.ok(
      footerSrc.includes(route),
      `SiteFooter must include link to ${route}`,
    );
    assert.ok(
      sitemapSrc.includes(route),
      `sitemap.ts must include ${route}`,
    );
  }

  assert.equal(UK_LEGAL_CONFIG.companyNumber, "13690145");
  assert.match(footerSrc, /UK_LEGAL_CONFIG\.legalEntityName/);
  assert.match(footerSrc, /UK_LEGAL_CONFIG\.companyNumber/);
  assert.match(footerSrc, /UK_LEGAL_CONFIG\.supportPhoneDisplay/);
  assert.match(footerSrc, /UK_LEGAL_CONFIG\.supportPhoneHref/);
  assert.match(footerSrc, /UK_LEGAL_CONFIG\.whatsappHref/);
  assert.match(footerSrc, /UK_LEGAL_CONFIG\.registeredAddress/);
  assert.match(footerSrc, /UK_LEGAL_CONFIG\.supportEmail/);
  assert.match(footerSrc, /hasConfirmedCompanyNumber/);
  assert.match(footerSrc, /hasStreetRegisteredAddress/);
  assert.match(footerSrc, /Registered in England &amp; Wales/);
  assert.doesNotMatch(footerSrc, /Tel:/);
});
