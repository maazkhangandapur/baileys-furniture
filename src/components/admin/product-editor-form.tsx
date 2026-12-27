"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";

import {
  archiveProductAction,
  updateProductDetailsAction,
} from "@/app/admin/catalogue/actions";
import { ProductWorkspaceContext } from "@/components/admin/product-workspace-context";
import { formatPenceToPounds } from "@/lib/admin/catalogue-contract";
import type {
  AdminCompanionProductChoice,
  AdminProductConfigurationEditorData,
} from "@/lib/admin/catalogue-mutations.server";
import {
  filterCompleteProductFaqs,
  parseProductFaqEntries,
  pipeStringToMultiline,
  serializeProductFaqEntries,
  type ProductFaqEntry,
} from "@/lib/admin/product-editor-contract";
import type {
  AdminProductImageRow,
  AdminProductOptionValueChoice,
} from "@/lib/admin/product-media-contract";
import {
  MAX_PRODUCT_CONTENT_BLOCKS,
  PRODUCT_CONTENT_BLOCK_PRESETS,
  resolveProductContentBlocks,
  syncLegacyColumnsFromContentBlocks,
} from "@/lib/catalogue/content-blocks";
import type {
  ProductAvailability,
  ProductContentBlock,
  ProductContentBlockPlacement,
  ProductContentBlockStyle,
  ProductRow,
  RobotsDirective,
} from "@/types/database";
import { ProductConfigurationBuilder } from "./product-configuration-builder";
import { ProductMediaManager } from "./product-media-modal";
import {
  DescriptionLinkToolbar,
  SearchableLinkList,
  type EditorInternalLinkOption,
  type TextareaSelectionRange,
} from "./searchable-link-picker";

export type { EditorInternalLinkOption };

type EditorTabId = "overview" | "variants" | "media" | "faqs";

type DraftContentBlock = {
  id: string;
  title: string;
  style: ProductContentBlockStyle;
  placement: ProductContentBlockPlacement;
  itemsText: string;
};

function toPayloadContentBlocks(
  blocks: readonly DraftContentBlock[],
): ProductContentBlock[] {
  return blocks.map((block) => ({
    id: block.id,
    title: block.title.trim(),
    style: block.style,
    placement: block.placement,
    items: block.itemsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  }));
}

const EMPTY_SELECTION: TextareaSelectionRange = {
  start: 0,
  end: 0,
  hasCursor: false,
};

function serializeDetailsDraft(params: {
  name: string;
  h1: string;
  slug: string;
  subcategoryCollection: string;
  availability: ProductAvailability;
  codEligible: boolean;
  robotsDirective: RobotsDirective;
  shortDescription: string;
  fullDescription: string;
  contentBlocks: readonly DraftContentBlock[];
  seoTitle: string;
  metaDescription: string;
  primaryKeyword: string;
  secondaryKeywords: string;
  ogTitle: string;
  ogDescription: string;
  internalLinkTargets: string;
  faqRows: readonly ProductFaqEntry[];
  technicalNotes: string;
}): string {
  return JSON.stringify({
    ...params,
    contentBlocks: params.contentBlocks.map((b) => ({
      id: b.id,
      title: b.title,
      style: b.style,
      placement: b.placement,
      itemsText: b.itemsText,
    })),
    faqRows: params.faqRows.map((row) => ({
      question: row.question,
      answer: row.answer,
    })),
  });
}

type ProductEditorFormProps = Readonly<{
  initialProduct: ProductRow;
  initialImages: readonly AdminProductImageRow[];
  optionValues: readonly AdminProductOptionValueChoice[];
  availableLinkTargets?: readonly EditorInternalLinkOption[];
  initialConfig?: AdminProductConfigurationEditorData;
  companions?: readonly AdminCompanionProductChoice[];
  variantsPanel?: ReactNode;
}>;

export function ProductEditorForm({
  initialProduct,
  initialImages,
  optionValues,
  availableLinkTargets = [],
  initialConfig,
  companions = [],
  variantsPanel,
}: ProductEditorFormProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<EditorTabId>("overview");
  const [imageCount, setImageCount] = useState(initialImages.length);
  const [fromPricePence, setFromPricePence] = useState(
    initialProduct.from_price_pence,
  );
  const [isConfigDirty, setIsConfigDirty] = useState(false);
  const [isConfigSaving, setIsConfigSaving] = useState(false);
  const [savedDetailsWithDirtyConfig, setSavedDetailsWithDirtyConfig] =
    useState(false);
  const hasVariantsPanel = Boolean(variantsPanel || initialConfig);

  const [isArchived, setIsArchived] = useState(
    initialProduct.import_ready === false,
  );
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const [name, setName] = useState(initialProduct.name);
  const [h1, setH1] = useState(initialProduct.h1);
  const [slug, setSlug] = useState(initialProduct.slug);
  const [savedSlug, setSavedSlug] = useState(initialProduct.slug);
  const [subcategoryCollection, setSubcategoryCollection] = useState(
    initialProduct.subcategory_collection,
  );
  const [availability, setAvailability] = useState<ProductAvailability>(
    initialProduct.availability,
  );
  const [codEligible, setCodEligible] = useState(initialProduct.cod_eligible);
  const [robotsDirective, setRobotsDirective] = useState<RobotsDirective>(
    initialProduct.robots_directive === "noindex,follow"
      ? "noindex,follow"
      : "index,follow",
  );

  const [shortDescription, setShortDescription] = useState(
    initialProduct.short_description,
  );
  const [fullDescription, setFullDescription] = useState(
    initialProduct.full_description,
  );
  const [contentBlocks, setContentBlocks] = useState<DraftContentBlock[]>(() =>
    resolveProductContentBlocks(initialProduct).map((block) => ({
      id: block.id,
      title: block.title,
      style: block.style,
      placement: block.placement,
      itemsText: block.items.join("\n"),
    })),
  );
  const nextBlockSeqRef = useRef(1);

  const [seoTitle, setSeoTitle] = useState(initialProduct.seo_title);
  const [metaDescription, setMetaDescription] = useState(
    initialProduct.meta_description,
  );
  const [primaryKeyword, setPrimaryKeyword] = useState(
    initialProduct.primary_keyword,
  );
  const [secondaryKeywords, setSecondaryKeywords] = useState(() =>
    pipeStringToMultiline(initialProduct.secondary_keywords),
  );
  const [ogTitle, setOgTitle] = useState(initialProduct.og_title ?? "");
  const [ogDescription, setOgDescription] = useState(
    initialProduct.og_description ?? "",
  );

  const [internalLinkTargets, setInternalLinkTargets] = useState(() =>
    pipeStringToMultiline(initialProduct.internal_link_targets),
  );
  const [faqRows, setFaqRows] = useState<ProductFaqEntry[]>(() =>
    parseProductFaqEntries(initialProduct.faq_prompts),
  );
  const [technicalNotes, setTechnicalNotes] = useState(
    initialProduct.technical_notes ?? "",
  );

  const currentDetailsSnapshot = serializeDetailsDraft({
    name,
    h1,
    slug,
    subcategoryCollection,
    availability,
    codEligible,
    robotsDirective,
    shortDescription,
    fullDescription,
    contentBlocks,
    seoTitle,
    metaDescription,
    primaryKeyword,
    secondaryKeywords,
    ogTitle,
    ogDescription,
    internalLinkTargets,
    faqRows,
    technicalNotes,
  });

  const [savedDetailsSnapshot, setSavedDetailsSnapshot] = useState(
    currentDetailsSnapshot,
  );
  const isDetailsDirty = currentDetailsSnapshot !== savedDetailsSnapshot;
  const hasAnyUnsavedChanges = isDetailsDirty || isConfigDirty;

  useEffect(() => {
    if (!hasAnyUnsavedChanges) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasAnyUnsavedChanges]);

  const handleConfigSaved = useCallback((nextFromPricePence?: number) => {
    setSavedDetailsWithDirtyConfig(false);
    if (typeof nextFromPricePence === "number") {
      setFromPricePence(nextFromPricePence);
    }
  }, []);

  const workspaceBridgeValue = useMemo(
    () => ({
      onConfigDirtyChange: setIsConfigDirty,
      onConfigSavingChange: setIsConfigSaving,
      onConfigSaved: handleConfigSaved,
    }),
    [handleConfigSaved],
  );

  const shortDescriptionRef = useRef<HTMLTextAreaElement | null>(null);
  const fullDescriptionRef = useRef<HTMLTextAreaElement | null>(null);
  const [shortSelection, setShortSelection] =
    useState<TextareaSelectionRange>(EMPTY_SELECTION);
  const [fullSelection, setFullSelection] =
    useState<TextareaSelectionRange>(EMPTY_SELECTION);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedTargetPaths = useMemo(() => {
    const paths = internalLinkTargets
      .split(/[\r\n|]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    return new Set(paths);
  }, [internalLinkTargets]);

  const readyFaqCount = useMemo(
    () => filterCompleteProductFaqs(faqRows).length,
    [faqRows],
  );

  const cleanSlugPreview = slug.trim().toLowerCase() || savedSlug;
  const slugChanged = cleanSlugPreview !== savedSlug;
  const liveCanonicalPath = `/products/${cleanSlugPreview}/`;
  const savedCanonicalPath = `/products/${savedSlug}/`;

  function syncSelectionFromElement(
    element: HTMLTextAreaElement,
    setSelection: (next: TextareaSelectionRange) => void,
  ) {
    setSelection({
      start: element.selectionStart ?? 0,
      end: element.selectionEnd ?? 0,
      hasCursor: true,
    });
  }

  function applyTextareaLink(
    textareaRef: RefObject<HTMLTextAreaElement | null>,
    setValue: (nextValue: string) => void,
    setSelection: (next: TextareaSelectionRange) => void,
    nextValue: string,
    nextCursor: number,
  ) {
    setValue(nextValue);
    setSelection({ start: nextCursor, end: nextCursor, hasCursor: true });
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  function handleSelectTargetPath(option: EditorInternalLinkOption) {
    const pathToAdd = option.path.trim();
    if (!pathToAdd) return;

    setInternalLinkTargets((prev) => {
      const existing = prev
        .split(/[\r\n|]+/)
        .map((item) => item.trim())
        .filter(Boolean);
      if (existing.includes(pathToAdd)) return prev;
      return [...existing, pathToAdd].join("\n");
    });
  }

  function handleAddFaqRow() {
    setFaqRows((prev) => [...prev, { question: "", answer: "" }]);
  }

  function handleUpdateFaqRow(
    index: number,
    field: "question" | "answer",
    value: string,
  ) {
    setFaqRows((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row,
      ),
    );
  }

  function handleRemoveFaqRow(index: number) {
    setFaqRows((prev) => prev.filter((_, rowIndex) => rowIndex !== index));
  }

  function handleAddPresetBlock(
    preset: (typeof PRODUCT_CONTENT_BLOCK_PRESETS)[number],
  ) {
    setContentBlocks((prev) => {
      if (prev.length >= MAX_PRODUCT_CONTENT_BLOCKS) return prev;
      const seq = nextBlockSeqRef.current++;
      return [
        ...prev,
        {
          id: `${preset.key}-${seq}`,
          title: preset.title,
          style: preset.style,
          placement: preset.placement,
          itemsText: "",
        },
      ];
    });
  }

  function handleUpdateContentBlock(
    index: number,
    patch: Partial<Omit<DraftContentBlock, "id">>,
  ) {
    setContentBlocks((prev) =>
      prev.map((block, idx) => (idx === index ? { ...block, ...patch } : block)),
    );
  }

  function handleMoveContentBlock(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    setContentBlocks((prev) => {
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }

  function handleRemoveContentBlock(index: number) {
    setContentBlocks((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setErrorMessage(null);
    setSavedDetailsWithDirtyConfig(false);

    try {
      const payloadBlocks = toPayloadContentBlocks(contentBlocks);
      const syncedLegacy = syncLegacyColumnsFromContentBlocks(payloadBlocks);

      const result = await updateProductDetailsAction(initialProduct.id, {
        name,
        h1,
        slug,
        subcategory_collection: subcategoryCollection,
        short_description: shortDescription,
        full_description: fullDescription,
        key_features: syncedLegacy.key_features,
        confirmed_specs: syncedLegacy.confirmed_specs,
        dimensions: syncedLegacy.dimensions,
        content_blocks: payloadBlocks,
        seo_title: seoTitle,
        meta_description: metaDescription,
        primary_keyword: primaryKeyword,
        secondary_keywords: secondaryKeywords,
        og_title: ogTitle.trim() || null,
        og_description: ogDescription.trim() || null,
        robots_directive: robotsDirective,
        internal_link_targets: internalLinkTargets,
        faq_prompts: serializeProductFaqEntries(faqRows),
        technical_notes: technicalNotes.trim() || null,
        availability,
        cod_eligible: codEligible,
      });

      if (!result.success) {
        setErrorMessage(
          result.error || "Failed to update product details. Please try again.",
        );
        return;
      }

      const nextSlug = result.slug || slug;
      if (result.slug) {
        setSlug(result.slug);
        setSavedSlug(result.slug);
      }
      setSavedDetailsSnapshot(
        serializeDetailsDraft({
          name,
          h1,
          slug: nextSlug,
          subcategoryCollection,
          availability,
          codEligible,
          robotsDirective,
          shortDescription,
          fullDescription,
          contentBlocks,
          seoTitle,
          metaDescription,
          primaryKeyword,
          secondaryKeywords,
          ogTitle,
          ogDescription,
          internalLinkTargets,
          faqRows,
          technicalNotes,
        }),
      );
      if (isConfigDirty) {
        setSavedDetailsWithDirtyConfig(true);
      }
      setSaveMessage(
        result.message || "Saved successfully. Storefront caches updated.",
      );
    } catch {
      setErrorMessage("Network error while saving product details.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveToggle(nextArchived: boolean) {
    setArchiving(true);
    setSaveMessage(null);
    setErrorMessage(null);

    try {
      const result = await archiveProductAction(initialProduct.id, nextArchived);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      const nextRobots: RobotsDirective = result.archived
        ? "noindex,follow"
        : "index,follow";
      setConfirmArchive(false);
      setIsArchived(result.archived);
      setRobotsDirective(nextRobots);
      setSavedDetailsSnapshot(
        serializeDetailsDraft({
          name,
          h1,
          slug,
          subcategoryCollection,
          availability,
          codEligible,
          robotsDirective: nextRobots,
          shortDescription,
          fullDescription,
          contentBlocks,
          seoTitle,
          metaDescription,
          primaryKeyword,
          secondaryKeywords,
          ogTitle,
          ogDescription,
          internalLinkTargets,
          faqRows,
          technicalNotes,
        }),
      );
      setSaveMessage(result.message);
      router.refresh();
    } catch {
      setErrorMessage("Network error while updating archive status.");
    } finally {
      setArchiving(false);
    }
  }

  return (
    <ProductWorkspaceContext.Provider value={workspaceBridgeValue}>
      <div className="space-y-6">
      {/* Top-level non-wrapping form element so Details & SEO inputs across Title card, Overview/FAQs tabs, and Sidebar participate without nesting Variants' form */}
      <form
        id="product-editor-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="sr-only"
        aria-hidden="true"
      />

      {/* Sticky Top Action Bar */}
      <header className="sticky top-0 z-20 flex flex-col gap-3 rounded-2xl border border-[#D5CEC2] bg-white/95 px-5 py-4 shadow-sm backdrop-blur-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/catalogue/"
              className="text-xs font-semibold text-[#192721] hover:text-[#9A7B3E] hover:underline"
            >
              ← Back to Catalogue
            </Link>
            <span className="text-xs text-[#D5CEC2]">|</span>
            <span className="inline-flex items-center rounded-md border border-[#C8A45D]/40 bg-[#FAF7F2] px-2 py-0.5 font-mono text-xs font-semibold text-[#141F1A]">
              {initialProduct.product_code}
            </span>
            <span className="text-xs font-medium text-[#5C5751]">
              {initialProduct.section}
            </span>
            <span className="inline-flex items-center rounded-md border border-[#D5CEC2] bg-[#FAF7F2] px-2 py-0.5 text-xs font-semibold text-[#141F1A]">
              From £{formatPenceToPounds(fromPricePence)}
            </span>
            {isArchived && (
              <span className="inline-flex items-center rounded-md border border-stone-300 bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-800">
                Archived
              </span>
            )}
          </div>
          <h1 className="truncate font-serif text-xl font-bold text-[#141F1A] sm:text-2xl">
            {name || initialProduct.name}
          </h1>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {hasAnyUnsavedChanges ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-amber-500"
              />
              Unsaved changes
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              All changes saved
            </span>
          )}

          {!isArchived && (
            <Link
              href={savedCanonicalPath}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-3.5 py-2 text-xs font-semibold text-[#141F1A] transition-colors hover:border-[#192721]"
            >
              <span>View Live Product</span>
              <span aria-hidden="true">↗</span>
            </Link>
          )}
        </div>
      </header>

      {isArchived && (
        <div
          role="status"
          className="rounded-xl border border-stone-300 bg-stone-100 px-4 py-3 text-sm font-medium text-stone-800"
        >
          <strong>Archived Product:</strong> Hidden from storefront collections,
          search, and sitemap while retaining all past order records. Click{" "}
          <strong>Restore Product</strong> in the sidebar to publish again.
        </div>
      )}

      {/* Global Status / Error Feedback */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800"
        >
          {errorMessage}
        </div>
      )}

      {saveMessage && !errorMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
        >
          {saveMessage}
        </div>
      )}

      {savedDetailsWithDirtyConfig && isConfigDirty && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
        >
          <span>
            Details &amp; SEO saved, but{" "}
            <strong>Variants &amp; Pricing</strong> still has unsaved changes.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("variants")}
              className="rounded-lg border border-amber-400 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              Review Variants
            </button>
            <button
              type="submit"
              form="product-config-builder-form"
              disabled={isConfigSaving}
              className="rounded-lg bg-[#192721] px-3 py-1 text-xs font-semibold text-white hover:bg-[#243830] disabled:opacity-50"
            >
              {isConfigSaving ? "Saving…" : "Save Options & Pricing"}
            </button>
          </div>
        </div>
      )}

      {/* 2-Column WordPress Editorial Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT MAIN COLUMN (8 cols) */}
        <div className="space-y-5 lg:col-span-8">
          {/* Top Title, H1 & Permalink Card (always visible) */}
          <section
            aria-labelledby="product-identity-heading"
            className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A7B3E]">
                  Product Identity &amp; Permalink
                </p>
                <h2
                  id="product-identity-heading"
                  className="font-serif text-lg font-bold text-[#141F1A]"
                >
                  Title, Heading &amp; URL Slug
                </h2>
              </div>
              {isDetailsDirty && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  Unsaved Details
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="product-name"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                >
                  Product Name
                </label>
                <input
                  id="product-name"
                  form="product-editor-form"
                  name="name"
                  type="text"
                  required
                  maxLength={200}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm font-medium text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="product-h1"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                >
                  Storefront H1 Heading
                </label>
                <input
                  id="product-h1"
                  form="product-editor-form"
                  name="h1"
                  type="text"
                  required
                  maxLength={240}
                  value={h1}
                  onChange={(e) => setH1(e.target.value)}
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm font-medium text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="product-slug"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                URL Slug
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  id="product-slug"
                  form="product-editor-form"
                  name="slug"
                  type="text"
                  required
                  maxLength={160}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2 font-mono text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721] sm:max-w-md"
                />
                <p className="text-xs text-[#5C5751]">
                  Permalink:{" "}
                  <code className="rounded bg-[#FAF7F2] px-1.5 py-0.5 font-mono text-[#141F1A]">
                    {liveCanonicalPath}
                  </code>
                </p>
              </div>
              {slugChanged && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-amber-800"
                >
                  Changing the slug updates the canonical URL from{" "}
                  {savedCanonicalPath} to {liveCanonicalPath}.
                </p>
              )}
            </div>
          </section>

          {/* Sticky Section Switcher Tabs */}
          <nav
            aria-label="Product Editor Sections"
            role="tablist"
            className="sticky top-[88px] z-10 flex flex-wrap gap-1.5 rounded-2xl border border-[#D5CEC2] bg-[#EFEAE0]/95 p-1.5 shadow-xs backdrop-blur-xs"
          >
            {(
              [
                {
                  id: "overview",
                  label: "Overview & Copy",
                  dirty: isDetailsDirty,
                  badge: null,
                },
                {
                  id: "variants",
                  label: "Variants & Pricing",
                  dirty: isConfigDirty,
                  badge: isConfigDirty ? "Unsaved" : null,
                },
                {
                  id: "media",
                  label: "Media & Colours",
                  dirty: false,
                  badge: String(imageCount),
                },
                {
                  id: "faqs",
                  label: "FAQs & Links",
                  dirty: false,
                  badge: String(readyFaqCount),
                },
              ] as const
            ).map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    isSelected
                      ? "bg-[#192721] text-white shadow-xs"
                      : "text-[#141F1A] hover:bg-white/80"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        tab.dirty
                          ? "bg-amber-400 text-[#141F1A]"
                          : isSelected
                            ? "bg-white/20 text-white"
                            : "bg-white text-[#5C5751]"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                  {!tab.badge && tab.dirty && (
                    <span
                      aria-label="Has unsaved changes"
                      className="h-2 w-2 rounded-full bg-amber-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* TAB 1: OVERVIEW & COPY (always mounted; hidden when inactive) */}
          <div
            role="tabpanel"
            aria-hidden={activeTab !== "overview"}
            className={activeTab === "overview" ? "space-y-6" : "hidden"}
          >
            {/* Descriptions & Specifications Card */}
            <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <legend className="px-2 font-serif text-lg font-bold text-[#141F1A]">
                Descriptions &amp; Specifications
              </legend>

              <div className="space-y-2">
                <DescriptionLinkToolbar
                  fieldId="product-short-description"
                  fieldLabel="Short Description (Hero Summary)"
                  value={shortDescription}
                  selection={shortSelection}
                  availableLinkTargets={availableLinkTargets}
                  onApplyLink={(nextValue, nextCursor) =>
                    applyTextareaLink(
                      shortDescriptionRef,
                      setShortDescription,
                      setShortSelection,
                      nextValue,
                      nextCursor,
                    )
                  }
                  onCancelFocusRestore={() =>
                    shortDescriptionRef.current?.focus()
                  }
                />
                <textarea
                  ref={shortDescriptionRef}
                  id="product-short-description"
                  form="product-editor-form"
                  name="short_description"
                  rows={3}
                  maxLength={1000}
                  value={shortDescription}
                  onChange={(e) => {
                    setShortDescription(e.target.value);
                    syncSelectionFromElement(e.currentTarget, setShortSelection);
                  }}
                  onSelect={(e) =>
                    syncSelectionFromElement(e.currentTarget, setShortSelection)
                  }
                  onKeyUp={(e) =>
                    syncSelectionFromElement(e.currentTarget, setShortSelection)
                  }
                  onMouseUp={(e) =>
                    syncSelectionFromElement(e.currentTarget, setShortSelection)
                  }
                  onFocus={(e) =>
                    syncSelectionFromElement(e.currentTarget, setShortSelection)
                  }
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>

              <div className="space-y-2">
                <DescriptionLinkToolbar
                  fieldId="product-full-description"
                  fieldLabel="Full Product Description"
                  value={fullDescription}
                  selection={fullSelection}
                  availableLinkTargets={availableLinkTargets}
                  onApplyLink={(nextValue, nextCursor) =>
                    applyTextareaLink(
                      fullDescriptionRef,
                      setFullDescription,
                      setFullSelection,
                      nextValue,
                      nextCursor,
                    )
                  }
                  onCancelFocusRestore={() =>
                    fullDescriptionRef.current?.focus()
                  }
                />
                <textarea
                  ref={fullDescriptionRef}
                  id="product-full-description"
                  form="product-editor-form"
                  name="full_description"
                  rows={7}
                  maxLength={20000}
                  value={fullDescription}
                  onChange={(e) => {
                    setFullDescription(e.target.value);
                    syncSelectionFromElement(e.currentTarget, setFullSelection);
                  }}
                  onSelect={(e) =>
                    syncSelectionFromElement(e.currentTarget, setFullSelection)
                  }
                  onKeyUp={(e) =>
                    syncSelectionFromElement(e.currentTarget, setFullSelection)
                  }
                  onMouseUp={(e) =>
                    syncSelectionFromElement(e.currentTarget, setFullSelection)
                  }
                  onFocus={(e) =>
                    syncSelectionFromElement(e.currentTarget, setFullSelection)
                  }
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
                <p className="text-xs text-[#5C5751]">
                  Highlight any phrase and click{" "}
                  <strong className="font-semibold text-[#141F1A]">
                    Link Selected Text
                  </strong>{" "}
                  to wrap it as{" "}
                  <code className="rounded bg-[#FAF7F2] px-1.5 py-0.5 font-mono text-[#141F1A]">
                    [Anchor Text](/beds/ottoman-beds/)
                  </code>
                  . External URLs are blocked.
                </p>
              </div>

            </fieldset>

            {/* Custom Product Sections Card */}
            <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <legend className="px-2 font-serif text-lg font-bold text-[#141F1A]">
                Custom Product Sections
              </legend>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEAE0] pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A7B3E]">
                    Flexible PDP Content Blocks
                  </p>
                  <p className="mt-0.5 text-xs text-[#5C5751]">
                    {contentBlocks.length} / {MAX_PRODUCT_CONTENT_BLOCKS} sections
                    configured. Add features, specifications, dimensions, care
                    guides, or custom cards in any order.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {PRODUCT_CONTENT_BLOCK_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      disabled={
                        contentBlocks.length >= MAX_PRODUCT_CONTENT_BLOCKS
                      }
                      onClick={() => handleAddPresetBlock(preset)}
                      className="rounded-xl border border-[#192721]/30 bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#192721] transition-colors hover:bg-[#192721] hover:text-white disabled:opacity-40"
                    >
                      {preset.buttonLabel}
                    </button>
                  ))}
                </div>
              </div>

              {contentBlocks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D5CEC2] bg-[#FAF7F2]/60 px-4 py-6 text-center">
                  <p className="text-xs text-[#5C5751]">
                    No custom sections on this product page. Use the preset
                    buttons above to add Features, Specifications, Dimensions,
                    Care &amp; Delivery, or a custom section.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {contentBlocks.map((block, index) => (
                    <div
                      key={block.id}
                      className="rounded-xl border border-[#D5CEC2] bg-[#FAF7F2]/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#5C5751]">
                          Section #{index + 1}
                        </span>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={index === 0}
                            aria-label={`Move section ${index + 1} up`}
                            onClick={() => handleMoveContentBlock(index, -1)}
                            className="rounded-lg border border-[#D5CEC2] bg-white px-2.5 py-1 text-xs font-semibold text-[#141F1A] hover:bg-stone-100 disabled:opacity-40"
                          >
                            ↑ Move Up
                          </button>
                          <button
                            type="button"
                            disabled={index === contentBlocks.length - 1}
                            aria-label={`Move section ${index + 1} down`}
                            onClick={() => handleMoveContentBlock(index, 1)}
                            className="rounded-lg border border-[#D5CEC2] bg-white px-2.5 py-1 text-xs font-semibold text-[#141F1A] hover:bg-stone-100 disabled:opacity-40"
                          >
                            ↓ Move Down
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove section ${index + 1}`}
                            onClick={() => handleRemoveContentBlock(index)}
                            className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Remove Section
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="space-y-1 sm:col-span-6">
                          <label
                            htmlFor={`section-title-${index}`}
                            className="block text-xs font-semibold text-[#141F1A]"
                          >
                            Section Title
                          </label>
                          <input
                            id={`section-title-${index}`}
                            name={`section_title_${index}`}
                            type="text"
                            required
                            maxLength={120}
                            value={block.title}
                            onChange={(e) =>
                              handleUpdateContentBlock(index, {
                                title: e.target.value,
                              })
                            }
                            placeholder="e.g. Key Features"
                            className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3 py-2 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                          />
                        </div>

                        <div className="space-y-1 sm:col-span-3">
                          <label
                            htmlFor={`section-style-${index}`}
                            className="block text-xs font-semibold text-[#141F1A]"
                          >
                            Layout Style
                          </label>
                          <select
                            id={`section-style-${index}`}
                            name={`section_style_${index}`}
                            value={block.style}
                            onChange={(e) =>
                              handleUpdateContentBlock(index, {
                                style: e.target.value as ProductContentBlockStyle,
                              })
                            }
                            className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3 py-2 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                          >
                            <option value="bullets">Bullets Grid</option>
                            <option value="specs">Spec List</option>
                            <option value="prose">Prose / Dimensions</option>
                          </select>
                        </div>

                        <div className="space-y-1 sm:col-span-3">
                          <label
                            htmlFor={`section-placement-${index}`}
                            className="block text-xs font-semibold text-[#141F1A]"
                          >
                            Placement
                          </label>
                          <select
                            id={`section-placement-${index}`}
                            name={`section_placement_${index}`}
                            value={block.placement}
                            onChange={(e) =>
                              handleUpdateContentBlock(index, {
                                placement: e.target
                                  .value as ProductContentBlockPlacement,
                              })
                            }
                            className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3 py-2 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                          >
                            <option value="main">Main Column (Left)</option>
                            <option value="aside">Specs Sidebar (Right)</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`section-items-${index}`}
                          className="block text-xs font-semibold text-[#141F1A]"
                        >
                          Lines / Items (One Per Line)
                        </label>
                        <textarea
                          id={`section-items-${index}`}
                          name={`section_items_${index}`}
                          rows={block.style === "prose" ? 3 : 4}
                          value={block.itemsText}
                          onChange={(e) =>
                            handleUpdateContentBlock(index, {
                              itemsText: e.target.value,
                            })
                          }
                          placeholder={
                            block.style === "specs"
                              ? "Origin: Made in the UK\nSafety: BS7177 Compliant"
                              : block.style === "prose"
                                ? "Double: W 145cm × L 205cm × H 122cm\nKing Size: W 160cm × L 215cm × H 122cm"
                                : "Handcrafted solid hardwood frame\nDeep button-tufted headboard"
                          }
                          className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </fieldset>

            {/* SEO & Social Metadata Card */}
            <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <legend className="px-2 font-serif text-lg font-bold text-[#141F1A]">
                SEO &amp; Social Metadata
              </legend>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="product-seo-title"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                  >
                    SEO Title (&lt;title&gt;)
                  </label>
                  <span
                    className={`text-xs font-semibold ${
                      seoTitle.trim().length > 60
                        ? "text-amber-700"
                        : "text-[#5C5751]"
                    }`}
                  >
                    {seoTitle.trim().length} / 60 chars
                  </span>
                </div>
                <input
                  id="product-seo-title"
                  form="product-editor-form"
                  name="seo_title"
                  type="text"
                  required
                  maxLength={300}
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="product-meta-description"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                  >
                    Meta Description
                  </label>
                  <span
                    className={`text-xs font-semibold ${
                      metaDescription.trim().length > 160
                        ? "text-amber-700"
                        : "text-[#5C5751]"
                    }`}
                  >
                    {metaDescription.trim().length} / 160 chars
                  </span>
                </div>
                <textarea
                  id="product-meta-description"
                  form="product-editor-form"
                  name="meta_description"
                  rows={3}
                  maxLength={500}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="product-primary-keyword"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                  >
                    Primary Focus Keyword
                  </label>
                  <input
                    id="product-primary-keyword"
                    form="product-editor-form"
                    name="primary_keyword"
                    type="text"
                    maxLength={200}
                    value={primaryKeyword}
                    onChange={(e) => setPrimaryKeyword(e.target.value)}
                    className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="product-secondary-keywords"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                  >
                    Secondary Keywords (One Per Line)
                  </label>
                  <textarea
                    id="product-secondary-keywords"
                    form="product-editor-form"
                    name="secondary_keywords"
                    rows={2}
                    maxLength={1000}
                    value={secondaryKeywords}
                    onChange={(e) => setSecondaryKeywords(e.target.value)}
                    className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="product-og-title"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                  >
                    OpenGraph Social Title (Optional)
                  </label>
                  <input
                    id="product-og-title"
                    form="product-editor-form"
                    name="og_title"
                    type="text"
                    maxLength={300}
                    value={ogTitle}
                    onChange={(e) => setOgTitle(e.target.value)}
                    placeholder="Defaults to SEO Title when blank"
                    className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="product-og-description"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                  >
                    OpenGraph Social Description (Optional)
                  </label>
                  <textarea
                    id="product-og-description"
                    form="product-editor-form"
                    name="og_description"
                    rows={2}
                    maxLength={500}
                    value={ogDescription}
                    onChange={(e) => setOgDescription(e.target.value)}
                    placeholder="Defaults to Meta Description when blank"
                    className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                  />
                </div>
              </div>

              {/* Live Google SERP Preview */}
              <div className="rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A7B3E]">
                  Google Search Snippet Preview
                </p>
                <div className="mt-2 space-y-1 rounded-lg border border-[#D5CEC2] bg-white p-4">
                  <p className="truncate text-xs text-[#202124]">
                    https://baileysfurniture.co.uk{liveCanonicalPath}
                  </p>
                  <p className="truncate text-lg font-medium text-[#1A0DAB]">
                    {seoTitle.trim() || h1.trim() || name.trim() || "Product Title"}
                  </p>
                  <p className="line-clamp-2 text-xs leading-5 text-[#4D5156]">
                    {metaDescription.trim() ||
                      shortDescription.trim() ||
                      "Add a compelling meta description to improve search click-through rates."}
                  </p>
                </div>
              </div>
            </fieldset>

            {/* Internal Technical Notes Card */}
            <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-3">
              <legend className="px-2 font-serif text-base font-bold text-[#141F1A]">
                Internal Technical Notes (Admin Only)
              </legend>
              <label
                htmlFor="product-technical-notes"
                className="sr-only"
              >
                Internal Technical Notes (Admin Only)
              </label>
              <textarea
                id="product-technical-notes"
                form="product-editor-form"
                name="technical_notes"
                rows={3}
                maxLength={5000}
                value={technicalNotes}
                onChange={(e) => setTechnicalNotes(e.target.value)}
                placeholder="Supplier codes, internal sourcing notes, or assembly reminders…"
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              />
            </fieldset>
          </div>

          {/* TAB 2: VARIANTS & PRICING (always mounted; hidden when inactive) */}
          <div
            role="tabpanel"
            aria-hidden={activeTab !== "variants"}
            className={activeTab === "variants" ? "space-y-6" : "hidden"}
          >
            {variantsPanel ? (
              variantsPanel
            ) : initialConfig ? (
              <ProductConfigurationBuilder
                productId={initialProduct.id}
                initialConfig={initialConfig}
                companions={companions}
                embedded
                onDirtyChange={setIsConfigDirty}
                onSavingChange={setIsConfigSaving}
                onSaved={handleConfigSaved}
              />
            ) : (
              <div className="rounded-2xl border border-[#D5CEC2] bg-white p-6 text-sm text-[#5C5751]">
                Variant and pricing configuration data is unavailable.
              </div>
            )}
          </div>

          {/* TAB 3: MEDIA & COLOURS (always mounted so in-flight uploads survive tab switches) */}
          <div
            role="tabpanel"
            aria-hidden={activeTab !== "media"}
            className={activeTab === "media" ? "space-y-6" : "hidden"}
          >
            <section
              aria-labelledby="product-images-heading"
              className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-5"
            >
              <div className="border-b border-[#D5CEC2] pb-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A7B3E]">
                  Storefront Photography &amp; Swatch Linking
                </p>
                <h2
                  id="product-images-heading"
                  className="mt-0.5 font-serif text-xl font-bold text-[#141F1A]"
                >
                  Product Images
                </h2>
                <p className="mt-0.5 text-xs text-[#5C5751]">
                  Upload photos, select the primary listing thumbnail, reorder
                  angles, or link specific photos to colour/fabric variants.
                </p>
              </div>

              <ProductMediaManager
                productId={initialProduct.id}
                productName={name || initialProduct.name}
                initialImages={initialImages}
                initialOptionValues={optionValues}
                onImageCountChange={setImageCount}
              />
            </section>
          </div>

          {/* TAB 4: FAQS & INTERNAL LINKS (always mounted; hidden when inactive) */}
          <div
            role="tabpanel"
            aria-hidden={activeTab !== "faqs"}
            className={activeTab === "faqs" ? "space-y-6" : "hidden"}
          >
            <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <legend className="px-2 font-serif text-lg font-bold text-[#141F1A]">
                Related Collections &amp; Internal Linking
              </legend>

              <div className="space-y-2">
                <label
                  htmlFor="product-internal-link-targets"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
                >
                  Internal Link Targets (One Relative Path Per Line)
                </label>

                {availableLinkTargets.length > 0 && (
                  <div className="rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] p-3.5 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C5751]">
                      Quick-Add Verified Category or Product Path
                    </p>
                    <SearchableLinkList
                      idPrefix="quick-add-link-target"
                      options={availableLinkTargets}
                      selectedPaths={selectedTargetPaths}
                      maxHeightClassName="max-h-48"
                      onSelect={handleSelectTargetPath}
                    />
                  </div>
                )}

                <textarea
                  id="product-internal-link-targets"
                  form="product-editor-form"
                  name="internal_link_targets"
                  rows={4}
                  maxLength={5000}
                  value={internalLinkTargets}
                  onChange={(e) => setInternalLinkTargets(e.target.value)}
                  placeholder="/beds/ottoman-beds/&#10;/products/cambridge-chesterfield-bed/"
                  className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 font-mono text-xs sm:text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                />
                <p className="text-xs text-[#5C5751]">
                  Relative internal paths starting with{" "}
                  <code className="rounded bg-[#FAF7F2] px-1 py-0.5 font-mono text-[#141F1A]">
                    /
                  </code>{" "}
                  render under &ldquo;Explore Related Collections &amp;
                  Pieces&rdquo; on the product page.
                </p>
              </div>
            </fieldset>

            <fieldset className="rounded-2xl border border-[#D5CEC2] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <legend className="px-2 font-serif text-lg font-bold text-[#141F1A]">
                Product FAQs &amp; Schema.org FAQPage
              </legend>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#5C5751]">
                  {readyFaqCount} Q&amp;A {readyFaqCount === 1 ? "pair" : "pairs"}{" "}
                  ready for customer accordion &amp; Google FAQPage schema.
                </p>

                <button
                  type="button"
                  onClick={handleAddFaqRow}
                  className="inline-flex items-center justify-center rounded-xl border border-[#192721] bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#192721] transition-colors hover:bg-[#192721] hover:text-white"
                >
                  + Add FAQ
                </button>
              </div>

              {faqRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D5CEC2] bg-[#FAF7F2]/60 px-4 py-6 text-center">
                  <p className="text-xs text-[#5C5751]">
                    No product FAQs added yet. Click{" "}
                    <strong className="font-semibold text-[#141F1A]">
                      + Add FAQ
                    </strong>{" "}
                    to create a Question &amp; Answer pair.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {faqRows.map((row, index) => (
                    <div
                      key={index}
                      className="rounded-xl border border-[#D5CEC2] bg-[#FAF7F2]/70 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#5C5751]">
                          FAQ #{index + 1}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove FAQ ${index + 1}`}
                          onClick={() => handleRemoveFaqRow(index)}
                          className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
                        >
                          Remove
                        </button>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`faq-question-${index}`}
                          className="block text-xs font-semibold text-[#141F1A]"
                        >
                          Question {index + 1}
                        </label>
                        <input
                          id={`faq-question-${index}`}
                          name={`faq_question_${index}`}
                          type="text"
                          value={row.question}
                          onChange={(e) =>
                            handleUpdateFaqRow(index, "question", e.target.value)
                          }
                          placeholder="e.g. How long does UK delivery take?"
                          className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`faq-answer-${index}`}
                          className="block text-xs font-semibold text-[#141F1A]"
                        >
                          Answer {index + 1}
                        </label>
                        <textarea
                          id={`faq-answer-${index}`}
                          name={`faq_answer_${index}`}
                          rows={2}
                          value={row.answer}
                          onChange={(e) =>
                            handleUpdateFaqRow(index, "answer", e.target.value)
                          }
                          placeholder="e.g. Delivered within 7–14 working days with 1-hour same-day ETA."
                          className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
                        />
                        {row.question.trim() && !row.answer.trim() ? (
                          <p className="text-[11px] font-medium text-amber-800">
                            Legacy prompt without an answer — add an answer above
                            to publish it on the product page &amp; FAQPage
                            schema.
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </fieldset>
          </div>
        </div>

        {/* RIGHT STICKY INSPECTOR SIDEBAR (4 cols) */}
        <aside
          aria-label="Product Publish and Metadata Inspector"
          className="space-y-5 lg:sticky lg:top-24 lg:col-span-4"
        >
          {/* Metabox 1: Publish & Status */}
          <section className="rounded-2xl border border-[#D5CEC2] bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-3">
              <h2 className="font-serif text-base font-bold text-[#141F1A]">
                Publish &amp; Status
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isArchived
                    ? "bg-stone-200 text-stone-800"
                    : "bg-emerald-50 text-emerald-800"
                }`}
              >
                {isArchived ? "Archived" : "Live"}
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="product-availability"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Stock Availability
              </label>
              <select
                id="product-availability"
                form="product-editor-form"
                name="availability"
                value={availability}
                onChange={(e) =>
                  setAvailability(e.target.value as ProductAvailability)
                }
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              >
                <option value="available">Available (In Stock)</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>

            <label
              htmlFor="product-cod-eligible"
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#EFEAE0] bg-[#FAF7F2] px-3.5 py-2.5 text-sm font-medium text-[#141F1A]"
            >
              <input
                id="product-cod-eligible"
                form="product-editor-form"
                name="cod_eligible"
                type="checkbox"
                checked={codEligible}
                onChange={(e) => setCodEligible(e.target.checked)}
                className="h-4 w-4 rounded border-[#D5CEC2] text-[#192721] focus:ring-[#192721]"
              />
              <span>Cash on Delivery (COD) Eligible</span>
            </label>

            {/* Dirty summary + Save triggers */}
            <div className="space-y-2.5 border-t border-[#EFEAE0] pt-3">
              {isDetailsDirty && (
                <p className="text-xs font-semibold text-amber-800">
                  Details &amp; SEO have unsaved changes.
                </p>
              )}

              <button
                type="submit"
                form="product-editor-form"
                disabled={saving}
                className="w-full rounded-xl bg-[#192721] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#243830] disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Details & SEO"}
              </button>

              {hasVariantsPanel && (activeTab === "variants" || isConfigDirty) && (
                <div className="space-y-1.5 pt-1">
                  {isConfigDirty && (
                    <p className="text-xs font-semibold text-amber-800">
                      Variants &amp; Pricing have unsaved edits.
                    </p>
                  )}
                  <button
                    type="submit"
                    form="product-config-builder-form"
                    disabled={isConfigSaving}
                    className="w-full rounded-xl border border-[#192721] bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#192721] transition-colors hover:bg-[#192721] hover:text-white disabled:opacity-50"
                  >
                    {isConfigSaving
                      ? "Saving Configuration…"
                      : "Save Options & Pricing"}
                  </button>
                </div>
              )}
            </div>

            {/* 2-step Archive / Restore Control */}
            <div className="border-t border-[#EFEAE0] pt-3">
              {confirmArchive ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#5C5751]">
                    {isArchived
                      ? "Restore this product back into public catalogue listings?"
                      : "Hide this product from storefront collections and search?"}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={archiving}
                      onClick={() => void handleArchiveToggle(!isArchived)}
                      className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50 ${
                        isArchived
                          ? "bg-emerald-700 hover:bg-emerald-800"
                          : "bg-red-600 hover:bg-red-700"
                      }`}
                    >
                      {archiving
                        ? "Updating…"
                        : isArchived
                          ? "Confirm Restore"
                          : "Confirm Archive"}
                    </button>
                    <button
                      type="button"
                      disabled={archiving}
                      onClick={() => setConfirmArchive(false)}
                      className="rounded-xl border border-[#D5CEC2] bg-white px-3 py-2 text-xs font-semibold text-[#5C5751] hover:bg-stone-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={archiving}
                  onClick={() => setConfirmArchive(true)}
                  className={`w-full rounded-xl border px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isArchived
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-stone-200 bg-stone-50 text-stone-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  }`}
                >
                  {isArchived ? "Restore Product" : "Archive"}
                </button>
              )}
            </div>
          </section>

          {/* Metabox 2: Categories & Collection Badge */}
          <section className="rounded-2xl border border-[#D5CEC2] bg-white p-5 shadow-xs space-y-3">
            <h2 className="border-b border-[#EFEAE0] pb-2.5 font-serif text-base font-bold text-[#141F1A]">
              Category &amp; Collection
            </h2>

            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wide text-[#5C5751]">
                Section
              </span>
              <span className="rounded-md bg-[#EFEAE0] px-2.5 py-1 font-semibold text-[#141F1A]">
                {initialProduct.section}
              </span>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="product-subcategory"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Subcategory Collection Label
              </label>
              <input
                id="product-subcategory"
                form="product-editor-form"
                name="subcategory_collection"
                type="text"
                required
                maxLength={160}
                value={subcategoryCollection}
                onChange={(e) => setSubcategoryCollection(e.target.value)}
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              />
            </div>
          </section>

          {/* Metabox 3: Search Indexing */}
          <section className="rounded-2xl border border-[#D5CEC2] bg-white p-5 shadow-xs space-y-3">
            <h2 className="border-b border-[#EFEAE0] pb-2.5 font-serif text-base font-bold text-[#141F1A]">
              Search Indexing
            </h2>

            <div className="space-y-1.5">
              <label
                htmlFor="product-robots"
                className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
              >
                Search Engine Indexing (Robots)
              </label>
              <select
                id="product-robots"
                form="product-editor-form"
                name="robots_directive"
                value={robotsDirective}
                onChange={(e) =>
                  setRobotsDirective(e.target.value as RobotsDirective)
                }
                className="w-full rounded-xl border border-[#D5CEC2] bg-white px-3.5 py-2.5 text-sm text-[#141F1A] focus:border-[#192721] focus:outline-hidden focus:ring-1 focus:ring-[#192721]"
              >
                <option value="index,follow">
                  index,follow (Public in Search)
                </option>
                <option value="noindex,follow">
                  noindex,follow (Hide from Search)
                </option>
              </select>
            </div>
          </section>

          {/* Metabox 4: Quick SEO & Content Summary */}
          <section className="rounded-2xl border border-[#D5CEC2] bg-white p-5 shadow-xs space-y-3">
            <h2 className="border-b border-[#EFEAE0] pb-2.5 font-serif text-base font-bold text-[#141F1A]">
              SEO &amp; Content Summary
            </h2>

            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#5C5751]">SEO Title</dt>
                <dd
                  className={`font-semibold ${
                    seoTitle.trim().length > 60
                      ? "text-amber-700"
                      : seoTitle.trim().length > 0
                        ? "text-emerald-700"
                        : "text-amber-700"
                  }`}
                >
                  {seoTitle.trim().length} / 60
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#5C5751]">Meta Description</dt>
                <dd
                  className={`font-semibold ${
                    metaDescription.trim().length > 160
                      ? "text-amber-700"
                      : metaDescription.trim().length > 0
                        ? "text-emerald-700"
                        : "text-amber-700"
                  }`}
                >
                  {metaDescription.trim().length} / 160
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#5C5751]">Product Photos</dt>
                <dd className="font-semibold text-[#141F1A]">
                  <button
                    type="button"
                    onClick={() => setActiveTab("media")}
                    className="underline decoration-[#D5CEC2] hover:text-[#9A7B3E]"
                  >
                    {imageCount} uploaded
                  </button>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#5C5751]">FAQPage Pairs</dt>
                <dd className="font-semibold text-[#141F1A]">
                  <button
                    type="button"
                    onClick={() => setActiveTab("faqs")}
                    className="underline decoration-[#D5CEC2] hover:text-[#9A7B3E]"
                  >
                    {readyFaqCount} ready
                  </button>
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
      </div>
    </ProductWorkspaceContext.Provider>
  );
}
