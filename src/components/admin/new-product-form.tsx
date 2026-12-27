"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";

import { createProductAction } from "@/app/admin/catalogue/actions";
import { parsePoundsToPence } from "@/lib/admin/catalogue-contract";
import type { AdminCategoryChoice } from "@/lib/admin/catalogue-mutations.server";
import {
  CATALOGUE_SECTIONS,
  PRICING_BASES,
  SET_SIZE_TIER_PRESETS,
  SIZE_TIER_PRESETS,
  slugifyProductName,
} from "@/lib/admin/product-create-contract";
import type {
  CatalogueSection,
  PriceKey,
  PricingBasis,
  ProductAvailability,
  RobotsDirective,
} from "@/types/database";

type NewProductFormProps = Readonly<{
  categories: readonly AdminCategoryChoice[];
}>;

export function NewProductForm({ categories }: NewProductFormProps) {
  const router = useRouter();

  const initialSection: CatalogueSection = "Beds";
  const initialSectionCats = useMemo(
    () => categories.filter((c) => c.section === initialSection),
    [categories],
  );
  const initialPrimaryCat =
    initialSectionCats.find((c) => c.page_level !== "Main Category") ??
    initialSectionCats[0] ??
    categories[0];

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [section, setSection] = useState<CatalogueSection>(initialSection);
  const [primaryCategoryId, setPrimaryCategoryId] = useState(
    initialPrimaryCat?.id ?? "",
  );
  const [extraCategoryIds, setExtraCategoryIds] = useState<string[]>([]);
  const [subcategoryCollection, setSubcategoryCollection] = useState(
    initialPrimaryCat?.label ?? initialSection,
  );
  const [subcategoryTouched, setSubcategoryTouched] = useState(false);

  const [pricingBasis, setPricingBasis] = useState<PricingBasis>("Base price");
  const [basePricePounds, setBasePricePounds] = useState("499.00");
  const [selectedTiers, setSelectedTiers] = useState<Record<string, boolean>>({
    single: true,
    small_double: true,
    double: true,
    king_size: true,
    "2_seater": true,
    "4_seater": true,
    "6_seater": false,
  });
  const [tierPricePounds, setTierPricePounds] = useState<Record<string, string>>(
    {
      single: "399.00",
      small_double: "449.00",
      double: "499.00",
      king_size: "599.00",
      "2_seater": "399.00",
      "4_seater": "549.00",
      "6_seater": "699.00",
    },
  );

  const [availability, setAvailability] =
    useState<ProductAvailability>("available");
  const [codEligible, setCodEligible] = useState(true);
  const [robotsDirective, setRobotsDirective] =
    useState<RobotsDirective>("index,follow");

  const [shortDescription, setShortDescription] = useState("");
  const [fullDescription, setFullDescription] = useState("");
  const [dimensions, setDimensions] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sectionCategories = useMemo(() => {
    const inSection = categories.filter((c) => c.section === section);
    return inSection.length > 0 ? inSection : categories;
  }, [categories, section]);

  const activeTierPresets = useMemo(
    () =>
      pricingBasis === "Size-based"
        ? SIZE_TIER_PRESETS
        : pricingBasis === "Set-size based"
          ? SET_SIZE_TIER_PRESETS
          : [],
    [pricingBasis],
  );

  function handleNameChange(nextName: string) {
    setName(nextName);
    if (!slugTouched) {
      setSlug(slugifyProductName(nextName));
    }
  }

  function handleSectionChange(nextSection: CatalogueSection) {
    setSection(nextSection);
    const matching = categories.filter((c) => c.section === nextSection);
    const preferred =
      matching.find((c) => c.page_level !== "Main Category") ??
      matching[0] ??
      categories[0];

    if (preferred) {
      setPrimaryCategoryId(preferred.id);
      if (!subcategoryTouched) {
        setSubcategoryCollection(preferred.label);
      }
    }
    setExtraCategoryIds([]);
  }

  function handlePrimaryCategoryChange(nextId: string) {
    setPrimaryCategoryId(nextId);
    setExtraCategoryIds((prev) => prev.filter((id) => id !== nextId));
    const cat = categories.find((c) => c.id === nextId);
    if (cat && !subcategoryTouched) {
      setSubcategoryCollection(cat.label);
    }
  }

  function toggleExtraCategory(categoryId: string) {
    setExtraCategoryIds((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      let initialPrices: Array<{ price_key: PriceKey; price_pence: number }>;

      if (pricingBasis === "Base price") {
        initialPrices = [
          {
            price_key: "base",
            price_pence: parsePoundsToPence(basePricePounds),
          },
        ];
      } else {
        const chosen = activeTierPresets.filter(
          (preset) => selectedTiers[preset.priceKey],
        );
        if (chosen.length === 0) {
          throw new Error(
            "Select and price at least one tier for this pricing basis.",
          );
        }
        initialPrices = chosen.map((preset) => ({
          price_key: preset.priceKey,
          price_pence: parsePoundsToPence(
            tierPricePounds[preset.priceKey] ?? "",
          ),
        }));
      }

      const result = await createProductAction({
        name,
        slug,
        section,
        primary_category_id: primaryCategoryId,
        extra_category_ids: extraCategoryIds,
        subcategory_collection: subcategoryCollection,
        pricing_basis: pricingBasis,
        initialPrices,
        availability,
        cod_eligible: codEligible,
        robots_directive: robotsDirective,
        short_description: shortDescription,
        full_description: fullDescription,
        dimensions: dimensions.trim() || null,
        seo_title: seoTitle,
        meta_description: metaDescription,
      });

      if (!result.ok) {
        setErrorMessage(result.error);
        setSubmitting(false);
        return;
      }

      router.push(`/admin/catalogue/${result.product.id}/?created=1`);
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to create product. Please check your inputs.",
      );
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800"
        >
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT MAIN COLUMN (8 cols): Title & Permalink, Pricing Model, Copy & SEO */}
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Product Title & Permalink */}
          <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <legend className="px-2 font-serif text-lg font-bold text-[#141F1A]">
              1. Product Identity &amp; Permalink
            </legend>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-product-name"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                >
                  Product Name
                </label>
                <input
                  id="new-product-name"
                  name="name"
                  type="text"
                  required
                  maxLength={200}
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Windsor Plush Ottoman Bed"
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-product-slug"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                >
                  URL Slug
                </label>
                <input
                  id="new-product-slug"
                  name="slug"
                  type="text"
                  required
                  maxLength={160}
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="windsor-plush-ottoman-bed"
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 font-mono text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
                <p className="text-xs text-[#5C5751]">
                  Canonical URL:{" "}
                  <code className="rounded bg-[#FAF7F2] px-1.5 py-0.5 font-mono text-[#141F1A]">
                    /products/{slug.trim().toLowerCase() || "product-slug"}/
                  </code>
                </p>
              </div>
            </div>
          </fieldset>

          {/* 2. Pricing Basis & Initial Pricing */}
          <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <legend className="px-2 font-serif text-lg font-bold text-[#141F1A]">
              2. Pricing Model &amp; Starting Prices
            </legend>

            <div className="max-w-sm space-y-1.5">
              <label
                htmlFor="new-product-pricing-basis"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Pricing Basis
              </label>
              <select
                id="new-product-pricing-basis"
                name="pricing_basis"
                value={pricingBasis}
                onChange={(e) =>
                  setPricingBasis(e.target.value as PricingBasis)
                }
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              >
                {PRICING_BASES.map((basis) => (
                  <option key={basis} value={basis}>
                    {basis}
                  </option>
                ))}
              </select>
            </div>

            {pricingBasis === "Base price" ? (
              <div className="max-w-xs space-y-1.5">
                <label
                  htmlFor="new-product-base-price"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                >
                  Base Price (GBP £)
                </label>
                <input
                  id="new-product-base-price"
                  name="base_price"
                  type="text"
                  inputMode="decimal"
                  required
                  value={basePricePounds}
                  onChange={(e) => setBasePricePounds(e.target.value)}
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeTierPresets.map((preset) => {
                  const enabled = Boolean(selectedTiers[preset.priceKey]);
                  return (
                    <div
                      key={preset.priceKey}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                        enabled
                          ? "border-[#192721]/35 bg-[#FAF7F2]/70"
                          : "border-[#D5CEC2] bg-stone-50/50 opacity-70"
                      }`}
                    >
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#141F1A]">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) =>
                            setSelectedTiers((prev) => ({
                              ...prev,
                              [preset.priceKey]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-[#D5CEC2] text-[#192721]"
                        />
                        <span>{preset.priceLabel}</span>
                      </label>

                      <div className="relative w-28">
                        <span
                          aria-hidden="true"
                          className="absolute top-2 left-2.5 text-xs font-semibold text-[#5C5751]"
                        >
                          £
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!enabled}
                          aria-label={`${preset.priceLabel} price`}
                          value={tierPricePounds[preset.priceKey] ?? ""}
                          onChange={(e) =>
                            setTierPricePounds((prev) => ({
                              ...prev,
                              [preset.priceKey]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-[#D5CEC2] bg-white py-1.5 pr-2 pl-6 text-sm font-semibold text-[#141F1A] disabled:bg-stone-100"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </fieldset>

          {/* 3. Initial Copy & SEO */}
          <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <legend className="px-2 font-serif text-lg font-bold text-[#141F1A]">
              3. Initial Descriptions &amp; SEO (Optional Now, Editable Next)
            </legend>

            <div className="space-y-1.5">
              <label
                htmlFor="new-product-short-desc"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Short Description
              </label>
              <textarea
                id="new-product-short-desc"
                name="short_description"
                rows={2}
                maxLength={1000}
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-product-full-desc"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Full Description
              </label>
              <textarea
                id="new-product-full-desc"
                name="full_description"
                rows={4}
                maxLength={20000}
                value={fullDescription}
                onChange={(e) => setFullDescription(e.target.value)}
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-product-dimensions"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                >
                  Dimensions (Optional)
                </label>
                <input
                  id="new-product-dimensions"
                  name="dimensions"
                  type="text"
                  maxLength={2000}
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  placeholder="e.g. Height 130cm x Width 145cm"
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-product-seo-title"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                >
                  SEO Title (Defaults to Product Name | Baileys Furniture)
                </label>
                <input
                  id="new-product-seo-title"
                  name="seo_title"
                  type="text"
                  maxLength={300}
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-product-meta-desc"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Meta Description
              </label>
              <textarea
                id="new-product-meta-desc"
                name="meta_description"
                rows={2}
                maxLength={500}
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              />
            </div>
          </fieldset>
        </div>

        {/* RIGHT STICKY SIDEBAR (4 cols): Publish & Visibility + Categories */}
        <aside
          aria-label="New Product Publish and Category Settings"
          className="space-y-5 lg:sticky lg:top-6 lg:col-span-4"
        >
          {/* Publish & Visibility Metabox */}
          <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 shadow-xs space-y-4">
            <legend className="px-1.5 font-serif text-base font-bold text-[#141F1A]">
              Publish &amp; Visibility
            </legend>

            <div className="space-y-1.5">
              <label
                htmlFor="new-product-availability"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Availability
              </label>
              <select
                id="new-product-availability"
                name="availability"
                value={availability}
                onChange={(e) =>
                  setAvailability(e.target.value as ProductAvailability)
                }
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              >
                <option value="available">In Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-product-robots"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Search Indexing
              </label>
              <select
                id="new-product-robots"
                name="robots_directive"
                value={robotsDirective}
                onChange={(e) =>
                  setRobotsDirective(e.target.value as RobotsDirective)
                }
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              >
                <option value="index,follow">index,follow</option>
                <option value="noindex,follow">noindex,follow</option>
              </select>
            </div>

            <label
              htmlFor="new-product-cod"
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#EFEAE0] bg-[#FAF7F2] px-3.5 py-2.5 text-sm font-medium text-[#141F1A]"
            >
              <input
                id="new-product-cod"
                name="cod_eligible"
                type="checkbox"
                checked={codEligible}
                onChange={(e) => setCodEligible(e.target.checked)}
                className="h-4 w-4 rounded border-[#D5CEC2] text-[#192721] focus:ring-[#192721]"
              />
              <span>Cash on Delivery (COD) Eligible</span>
            </label>

            <div className="space-y-3 border-t border-[#EFEAE0] pt-3">
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#192721] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#243830] disabled:opacity-50"
              >
                {submitting
                  ? "Creating Product…"
                  : "Create Product & Configure Variants / Photos →"}
              </button>

              <Link
                href="/admin/catalogue/"
                className="block text-center text-xs font-semibold text-[#5C5751] hover:text-[#141F1A]"
              >
                ← Back to Catalogue
              </Link>
            </div>
          </fieldset>

          {/* Category Placement Metabox */}
          <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 shadow-xs space-y-4">
            <legend className="px-1.5 font-serif text-base font-bold text-[#141F1A]">
              Category Placement
            </legend>

            <div className="space-y-1.5">
              <label
                htmlFor="new-product-section"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Catalogue Section
              </label>
              <select
                id="new-product-section"
                name="section"
                value={section}
                onChange={(e) =>
                  handleSectionChange(e.target.value as CatalogueSection)
                }
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              >
                {CATALOGUE_SECTIONS.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-product-primary-category"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Primary Category
              </label>
              <select
                id="new-product-primary-category"
                name="primary_category_id"
                required
                value={primaryCategoryId}
                onChange={(e) => handlePrimaryCategoryChange(e.target.value)}
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              >
                {sectionCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({cat.url_path})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-product-subcategory"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Subcategory Collection Badge
              </label>
              <input
                id="new-product-subcategory"
                name="subcategory_collection"
                type="text"
                required
                maxLength={160}
                value={subcategoryCollection}
                onChange={(e) => {
                  setSubcategoryTouched(true);
                  setSubcategoryCollection(e.target.value);
                }}
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              />
            </div>

            {sectionCategories.length > 1 && (
              <div className="space-y-2 border-t border-[#EFEAE0] pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#5C5751]">
                  Additional Collection Listings (Optional)
                </p>
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {sectionCategories
                    .filter(
                      (c) =>
                        c.id !== primaryCategoryId &&
                        c.page_level !== "Main Category",
                    )
                    .map((cat) => (
                      <label
                        key={cat.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#EFEAE0] bg-[#FAF7F2]/60 px-3 py-2 text-xs text-[#141F1A]"
                      >
                        <input
                          type="checkbox"
                          checked={extraCategoryIds.includes(cat.id)}
                          onChange={() => toggleExtraCategory(cat.id)}
                          className="h-3.5 w-3.5 rounded border-[#D5CEC2] text-[#192721] focus:ring-[#192721]"
                        />
                        <span className="truncate">{cat.label}</span>
                      </label>
                    ))}
                </div>
              </div>
            )}
          </fieldset>
        </aside>
      </div>
    </form>
  );
}
