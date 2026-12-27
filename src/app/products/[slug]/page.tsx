import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import {
  Breadcrumbs,
  buildCategoryBreadcrumbs,
  type BreadcrumbItem,
} from "@/components/catalogue/breadcrumbs";
import { ProductDetailInteractive } from "@/components/catalogue/product-detail-interactive";
import { RichInternalText } from "@/components/catalogue/rich-internal-text";
import { Container } from "@/components/ui/container";
import {
  filterCompleteProductFaqs,
  parseProductFaqEntries,
} from "@/lib/admin/product-editor-contract";
import {
  resolveProductContentBlocks,
  type ProductContentBlock,
} from "@/lib/catalogue/content-blocks";
import {
  getProductDetail,
  getPublicCategories,
  getPublicInternalLinkDirectory,
  getPublicProductRoutes,
} from "@/lib/catalogue/repository";
import { isCanonicalProductPath } from "@/lib/catalogue/route-paths";
import {
  createInitialConfigurationSelections,
  flattenSelectedOptionValueIds,
} from "@/lib/pricing/configuration-state";
import {
  buildProductConfiguration,
  priceProductConfiguration,
} from "@/lib/pricing/engine";
import { productMetadata } from "@/lib/seo/catalogue-metadata";
import {
  formatSlugTitleFromPath,
  parseInternalLinkTargets,
} from "@/lib/seo/internal-links";
import {
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildProductJsonLd,
  resolveSiteUrl,
  serializeJsonLd,
} from "@/lib/seo/json-ld";

type ProductPageProps = Readonly<{
  params: Promise<{ slug: string }>;
}>;

// This database-backed dynamic route has an explicit loading boundary and is
// allowed to block while its cached catalogue detail resolves.
export const instant = false;

function renderProductContentBlock(block: ProductContentBlock) {
  const headingId = `content-block-${block.id}`;

  if (block.style === "bullets") {
    return (
      <section key={block.id} aria-labelledby={headingId}>
        <h2
          id={headingId}
          className="font-serif text-xl sm:text-2xl font-bold text-[#141F1A]"
        >
          {block.title}
        </h2>
        <ul
          className={`mt-4 grid gap-3 ${
            block.placement === "main" ? "sm:grid-cols-2" : ""
          }`}
        >
          {block.items.map((item, idx) => (
            <li
              key={`${block.id}-${idx}`}
              className="flex min-w-0 gap-3 rounded-2xl border border-[#D5CEC2] bg-white p-4 text-xs sm:text-sm leading-6 text-[#3D3832] shadow-sm"
            >
              <span
                aria-hidden="true"
                className="mt-2 size-2 shrink-0 rounded-full bg-[#9A7B3E]"
              />
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{item}</span>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (block.style === "specs") {
    return (
      <div
        key={block.id}
        className="rounded-2xl border border-[#D5CEC2] bg-white p-6 shadow-sm"
        aria-labelledby={headingId}
      >
        <h2
          id={headingId}
          className="font-serif text-lg font-bold text-[#141F1A]"
        >
          {block.title}
        </h2>
        <ul className="mt-4 space-y-2.5 text-xs sm:text-sm leading-6 text-[#3D3832]">
          {block.items.map((item, idx) => (
            <li key={`${block.id}-${idx}`} className="flex min-w-0 items-start gap-2">
              <span className="font-bold text-[#9A7B3E]">•</span>
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{item}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div
      key={block.id}
      className="rounded-2xl border border-[#D5CEC2] bg-white p-6 shadow-sm"
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className="font-serif text-lg font-bold text-[#141F1A]">
        {block.title}
      </h2>
      <p className="mt-3 break-words [overflow-wrap:anywhere] whitespace-pre-line text-xs sm:text-sm leading-6 text-[#3D3832]">
        {block.items.join("\n")}
      </p>
    </div>
  );
}

const getProductPageData = cache(async (slug: string) => {
  const [detail, categories, linkDirectory] = await Promise.all([
    getProductDetail(slug),
    getPublicCategories(),
    getPublicInternalLinkDirectory().catch(() => []),
  ]);

  if (!detail || !isCanonicalProductPath(detail.product.canonical_path, slug)) {
    return null;
  }

  const primaryCategory = categories.find(
    (category) => category.id === detail.product.primary_category_id,
  );
  const breadcrumbs: BreadcrumbItem[] = primaryCategory
    ? buildCategoryBreadcrumbs(primaryCategory, categories).map((item) =>
        item.label === primaryCategory.label && !item.href
          ? { ...item, href: primaryCategory.url_path }
          : item,
      )
    : [{ href: "/", label: "Home" }];

  breadcrumbs.push({ label: detail.product.name });
  return { detail, breadcrumbs, linkDirectory };
});

export async function generateStaticParams() {
  const routes = await getPublicProductRoutes();
  const firstRoute = routes[0];
  return firstRoute ? [{ slug: firstRoute.slug }] : [];
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProductPageData(slug);
  if (!data) notFound();
  return productMetadata(data.detail.product, {
    primaryImageUrl: data.detail.primaryImageUrl,
    primaryImageAlt: data.detail.images[0]?.altText,
  });
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const data = await getProductPageData(slug);
  if (!data) notFound();

  const { detail, breadcrumbs, linkDirectory } = data;
  const { product, fixedComponents, images, primaryImageUrl } = detail;
  const contentBlocks = resolveProductContentBlocks({
    key_features: product.key_features,
    confirmed_specs: product.confirmed_specs,
    dimensions: product.dimensions,
    content_blocks: product.content_blocks,
  });
  const mainBlocks = contentBlocks.filter((b) => b.placement === "main");
  const asideBlocks = contentBlocks.filter((b) => b.placement === "aside");

  const linkLabelByPath = new Map<string, string>(
    linkDirectory.map((entry) => [entry.path, entry.label]),
  );
  const relatedLinks = parseInternalLinkTargets(product.internal_link_targets)
    .filter((targetPath) => targetPath !== product.canonical_path)
    .map((targetPath) => ({
      path: targetPath,
      label: linkLabelByPath.get(targetPath) ?? formatSlugTitleFromPath(targetPath),
    }));

  const productFaqs = filterCompleteProductFaqs(
    parseProductFaqEntries(product.faq_prompts),
  );
  const faqJsonLd = buildFaqPageJsonLd(productFaqs);

  const configuration = buildProductConfiguration(detail);
  const initialSelections = createInitialConfigurationSelections(configuration);
  const initialQuote = priceProductConfiguration(detail, {
    productCode: product.product_code,
    selectedOptionValueIds: flattenSelectedOptionValueIds(
      configuration,
      initialSelections,
    ),
    quantity: 1,
  });

  const siteUrl = resolveSiteUrl();
  const productJsonLd = buildProductJsonLd(detail, siteUrl);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    breadcrumbs.map((crumb) => ({
      name: crumb.label,
      path: crumb.href || product.canonical_path,
    })),
    siteUrl,
  );

  return (
    <article className="relative min-h-screen bg-[#FAF7F2] pb-24 lg:pb-16 pt-6 sm:pt-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(productJsonLd),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(breadcrumbJsonLd),
        }}
      />
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(faqJsonLd),
          }}
        />
      ) : null}
      {/* Signature Top Atmospheric Wash (Deep Heritage Green to Transparent) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-[#192721]/10 via-[#192721]/[0.03] to-transparent"
        aria-hidden="true"
      />

      <div className="relative z-10">
        <Container>
          <Breadcrumbs items={breadcrumbs} />

          {/* Top Hero Section (Interactive Gallery + Configurator) */}
          <ProductDetailInteractive
            productName={product.name}
            section={product.section}
            availability={product.availability}
            codEligible={product.cod_eligible}
            fromPricePence={product.from_price_pence}
            slug={product.slug}
            canonicalPath={product.canonical_path}
            subcategory={product.subcategory_collection}
            h1={product.h1 || product.name}
            shortDescription={product.short_description}
            images={images}
            primaryImageUrl={primaryImageUrl}
            configuration={configuration}
            initialQuote={initialQuote}
          />

          {/* Lower Content: Editorial Description & Specifications */}
          <section className="pt-10">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
              {/* Left Column: Product Description & Key Features */}
              <div className="min-w-0 space-y-10 lg:col-span-7">
                {product.full_description ? (
                  <section aria-labelledby="description-heading">
                    <p className="text-xs font-bold tracking-[0.16em] text-[#9A7B3E] uppercase">
                      Artisanal Craftsmanship
                    </p>
                    <h2
                      id="description-heading"
                      className="mt-2 font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#141F1A]"
                    >
                      Product Description
                    </h2>
                    <p className="mt-4 break-words [overflow-wrap:anywhere] whitespace-pre-line text-sm sm:text-base leading-relaxed text-[#3D3832]">
                      <RichInternalText text={product.full_description} />
                    </p>
                  </section>
                ) : null}

                {mainBlocks.map(renderProductContentBlock)}

                {productFaqs.length > 0 ? (
                  <section aria-labelledby="product-faqs-heading">
                    <p className="text-xs font-bold tracking-[0.16em] text-[#9A7B3E] uppercase">
                      Customer Questions
                    </p>
                    <h2
                      id="product-faqs-heading"
                      className="mt-1.5 font-serif text-xl sm:text-2xl font-bold text-[#141F1A]"
                    >
                      Product FAQs
                    </h2>
                    <div className="mt-4 divide-y divide-[#D5CEC2]/80 rounded-2xl border border-[#D5CEC2] bg-white shadow-sm">
                      {productFaqs.map((faq, index) => (
                        <details
                          key={`${index}-${faq.question}`}
                          className="group p-5"
                        >
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-serif text-sm sm:text-base font-semibold text-[#141F1A] [&::-webkit-details-marker]:hidden">
                            <span>{faq.question}</span>
                            <span
                              aria-hidden="true"
                              className="shrink-0 text-lg font-normal text-[#9A7B3E] transition-transform duration-200 group-open:rotate-45"
                            >
                              +
                            </span>
                          </summary>
                          <p className="mt-3 text-xs sm:text-sm leading-relaxed text-[#3D3832]">
                            <RichInternalText text={faq.answer} />
                          </p>
                        </details>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>

              {/* Right Column: Custom Specs/Dimensions Blocks & Inclusions */}
              <aside className="space-y-6 lg:col-span-5">
                {asideBlocks.map(renderProductContentBlock)}

                {fixedComponents.length > 0 ? (
                  <div
                    className="rounded-2xl border border-[#D5CEC2] bg-white p-6 shadow-sm"
                    aria-labelledby="components-heading"
                  >
                    <h2
                      id="components-heading"
                      className="font-serif text-lg font-bold text-[#141F1A]"
                    >
                      Included at No Extra Charge
                    </h2>
                    <ul className="mt-4 space-y-2.5 text-xs sm:text-sm leading-6 text-[#3D3832]">
                      {fixedComponents.map((component) => (
                        <li key={component.id} className="flex gap-2.5">
                          <span
                            aria-hidden="true"
                            className="font-bold text-[#192721]"
                          >
                            ✓
                          </span>
                          <span>{component.component}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </aside>
            </div>
          </section>

          {relatedLinks.length > 0 ? (
            <section
              aria-labelledby="related-links-heading"
              className="mt-10 rounded-3xl border border-[#D5CEC2] bg-[#EFEAE0]/70 p-6 shadow-sm sm:p-8"
            >
              <p className="text-xs font-bold tracking-[0.16em] text-[#9A7B3E] uppercase">
                Curated Connections
              </p>
              <h2
                id="related-links-heading"
                className="mt-1 font-serif text-xl sm:text-2xl font-bold text-[#141F1A]"
              >
                Explore Related Collections &amp; Pieces
              </h2>
              <div className="mt-4 flex flex-wrap gap-3">
                {relatedLinks.map((item) => (
                  <Link
                    key={item.path}
                    href={item.path}
                    className="group inline-flex items-center gap-2 rounded-xl border border-[#D5CEC2] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#141F1A] transition-colors hover:border-[#192721] hover:bg-[#192721] hover:text-[#FAF7F2]"
                  >
                    <span>{item.label}</span>
                    <span
                      aria-hidden="true"
                      className="text-[#9A7B3E] transition-colors group-hover:text-[#D4AF63]"
                    >
                      →
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </Container>
      </div>
    </article>
  );
}
