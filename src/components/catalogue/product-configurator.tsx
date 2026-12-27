"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useBasket } from "@/components/basket/basket-provider";
import { RichInternalText } from "@/components/catalogue/rich-internal-text";
import { WishlistToggleButton } from "@/components/wishlist/wishlist-toggle-button";
import {
  resolveProductImageForSelections,
} from "@/lib/catalogue/gallery-sync";
import type { ProductGalleryImage } from "@/lib/catalogue/types";
import { BasketModelError } from "@/lib/basket/model";
import {
  configurationRequestSignature,
  createInitialConfigurationSelections,
  flattenSelectedOptionValueIds,
  isConfigurationComplete,
  isConfigurationValueAvailable,
  reconcileConfigurationQuantities,
  reconcileConfigurationSelections,
  resolveSelectionsFromSearchParams,
  type ConfigurationQuantities,
  type ConfigurationSelections,
} from "@/lib/pricing/configuration-state";
import type {
  ProductConfigurationGroup,
  ProductConfigurationModel,
  ProductConfigurationValue,
  ProductPricingResult,
} from "@/lib/pricing/engine";

type QuoteResponse =
  | Readonly<{ ok: true; quote: ProductPricingResult }>
  | Readonly<{
      ok: false;
      error: Readonly<{ code: string; message: string }>;
    }>;

type ProductConfiguratorProps = Readonly<{
  configuration: ProductConfigurationModel;
  initialQuote: ProductPricingResult | null;
  canonicalPath: string;
  subcategory?: string;
  h1?: string;
  shortDescription?: string;
  codEligible?: boolean;
  slug?: string;
  section?: string;
  images?: readonly ProductGalleryImage[];
  primaryImageUrl?: string | null;
  onSelectionsChange?: (
    selectedOptionValueIds: readonly string[],
    meta: { isInitial: boolean; isCarriedOver: boolean },
  ) => void;
}>;

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

function formatPence(value: number): string {
  return gbp.format(value / 100);
}

function emptyChoiceLabel(group: ProductConfigurationGroup): string {
  if (group.name === "Mattress") return "No mattress";
  if (group.name === "Headboard") return "No headboard";
  return `No ${group.name.toLowerCase()}`;
}

const BED_SIZE_DIMENSIONS: Record<string, string> = {
  single: "3'0\" × 6'3\" (90cm x 190cm)",
  "small double": "4'0\" × 6'3\" (120cm x 190cm)",
  double: "4'6\" × 6'3\" (135cm x 190cm)",
  "king size": "5'0\" × 6'6\" (150cm x 200cm)",
  king: "5'0\" × 6'6\" (150cm x 200cm)",
  "super king": "6'0\" × 6'6\" (180cm x 200cm)",
  "super king size": "6'0\" × 6'6\" (180cm x 200cm)",
};

function getBedSizeDimension(label: string): string | undefined {
  return BED_SIZE_DIMENSIONS[label.trim().toLowerCase()];
}

const SWATCH_COLOR_MAP: Record<string, string> = {
  black: "#1C1C1E",
  "charcoal grey": "#3A3D40",
  "dark grey": "#4A4D50",
  grey: "#7C8085",
  "light grey": "#C5C7CB",
  steel: "#71797E",
  silver: "#D1D5DB",
  beige: "#D4C7B5",
  cream: "#F5F2EB",
  white: "#FAF9F6",
  pearl: "#EAE6DF",
  mink: "#8E7D73",
  brown: "#5C4033",
  walnut: "#4B3621",
  oak: "#B8860B",
  "sage green": "#8A9A86",
  sage: "#9EAB9A",
  "forest green": "#1E3F20",
  green: "#2E5339",
  teal: "#1F4E5B",
  blue: "#2A4B7C",
  pink: "#D9A0A0",
  mustard: "#D4A017",
  lime: "#A4C639",
  "black & oak": "linear-gradient(135deg, #1C1C1E 50%, #B8860B 50%)",
  "white & oak": "linear-gradient(135deg, #FAF9F6 50%, #B8860B 50%)",
  "black & grey": "linear-gradient(135deg, #1C1C1E 50%, #7C8085 50%)",
  "black grey": "#333538",
  "brown & beige": "linear-gradient(135deg, #5C4033 50%, #D4C7B5 50%)",
};

function getSwatchBackground(label: string): string | undefined {
  return SWATCH_COLOR_MAP[label.trim().toLowerCase()];
}

function ValueLabel({ value }: Readonly<{ value: ProductConfigurationValue }>) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="font-medium text-[#1A1816]">{value.label}</span>
      {value.priceStatus === "included" ? (
        <span className="mt-0.5 text-xs font-medium text-emerald-700">Included</span>
      ) : null}
    </span>
  );
}

export function ProductConfigurator({
  configuration,
  initialQuote,
  canonicalPath,
  subcategory,
  h1,
  shortDescription,
  slug,
  section,
  images,
  primaryImageUrl,
  onSelectionsChange,
}: ProductConfiguratorProps) {
  const resolvedSlug =
    slug ||
    canonicalPath.split("/").filter(Boolean).pop() ||
    configuration.product.code;
  const basket = useBasket();
  const searchParams = useSearchParams();
  const searchSize = searchParams?.get("size") ?? undefined;
  const searchChairs = searchParams?.get("chairs") ?? undefined;
  const searchColour = searchParams?.get("colour") ?? undefined;
  const searchMaterial = searchParams?.get("material") ?? undefined;

  const defaultInitialSelections = useMemo(
    () => createInitialConfigurationSelections(configuration),
    [configuration],
  );
  const defaultInitialSignature = useMemo(
    () =>
      configurationRequestSignature(
        configuration,
        defaultInitialSelections,
        {},
      ),
    [configuration, defaultInitialSelections],
  );

  const initialSelections = useMemo(() => {
    if (!searchSize && !searchChairs && !searchColour && !searchMaterial) {
      return defaultInitialSelections;
    }
    return resolveSelectionsFromSearchParams(configuration, {
      size: searchSize,
      chairs: searchChairs,
      colour: searchColour,
      material: searchMaterial,
    });
  }, [
    configuration,
    defaultInitialSelections,
    searchSize,
    searchChairs,
    searchColour,
    searchMaterial,
  ]);

  const carriedOverSignature = useMemo(
    () =>
      configurationRequestSignature(
        configuration,
        initialSelections,
        {},
      ),
    [configuration, initialSelections],
  );

  const isCarriedOver = carriedOverSignature !== defaultInitialSignature;

  const [selections, setSelections] =
    useState<ConfigurationSelections>(initialSelections);
  const [quantities, setQuantities] = useState<ConfigurationQuantities>({});
  const [productQuantity, setProductQuantity] = useState(1);
  const requestSequence = useRef(0);
  const isInitialMount = useRef(true);
  const syncedInitialRef = useRef(false);
  const addInFlight = useRef(false);

  useEffect(() => {
    if (syncedInitialRef.current || !onSelectionsChange) return;
    syncedInitialRef.current = true;
    const initialIds = flattenSelectedOptionValueIds(
      configuration,
      initialSelections,
    );
    onSelectionsChange(initialIds, { isInitial: true, isCarriedOver });
  }, [configuration, initialSelections, isCarriedOver, onSelectionsChange]);

  const [quoteCache, setQuoteCache] = useState(
    () =>
      new Map<string, ProductPricingResult>(
        initialQuote ? [[defaultInitialSignature, initialQuote]] : [],
      ),
  );
  const [quoteResponse, setQuoteResponse] = useState<{
    signature: string;
    quote: ProductPricingResult | null;
    error: string | null;
  }>({
    signature: isCarriedOver ? carriedOverSignature : defaultInitialSignature,
    quote: isCarriedOver ? null : initialQuote,
    error: null,
  });
  const [adding, setAdding] = useState(false);
  const [basketFeedback, setBasketFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const complete = isConfigurationComplete(configuration, selections);
  const signature = configurationRequestSignature(
    configuration,
    selections,
    quantities,
  );
  const cachedQuote = quoteCache.get(signature) ?? null;
  const matchingResponse =
    quoteResponse.signature === signature ? quoteResponse : null;
  const quote = complete
    ? cachedQuote ?? matchingResponse?.quote ?? null
    : null;
  const quoteState: "ready" | "loading" | "incomplete" | "error" =
    !complete
      ? "incomplete"
      : quote
        ? "ready"
        : matchingResponse?.error
          ? "error"
          : "loading";
  const quoteMessage =
    quoteState === "incomplete"
      ? "Choose all required options to see an authoritative price."
      : quoteState === "error"
        ? matchingResponse?.error ?? "An authoritative price is unavailable."
        : null;

  useEffect(() => {
    if (!complete) {
      requestSequence.current += 1;
      return;
    }

    const cached = quoteCache.get(signature);
    if (cached) return;

    const controller = new AbortController();
    const sequence = ++requestSequence.current;

    // Fast-path on initial mount if carried-over variant changed selections
    const delay = isInitialMount.current && isCarriedOver ? 0 : 180;
    isInitialMount.current = false;

    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/pricing/quote/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productCode: configuration.product.code,
            selectedOptionValueIds: flattenSelectedOptionValueIds(
              configuration,
              selections,
            ),
            optionValueQuantities: quantities,
            quantity: 1,
          }),
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as QuoteResponse;
        if (sequence !== requestSequence.current) return;
        if (!response.ok || !result.ok) {
          setQuoteResponse({
            signature,
            quote: null,
            error: result.ok
              ? "An authoritative price is unavailable for this configuration."
              : result.error.message,
          });
          return;
        }
        setQuoteCache((current) => {
          const next = new Map(current);
          next.set(signature, result.quote);
          return next;
        });
        setQuoteResponse({ signature, quote: result.quote, error: null });
      } catch (error) {
        if (controller.signal.aborted || sequence !== requestSequence.current) return;
        setQuoteResponse({
          signature,
          quote: null,
          error:
            error instanceof Error
              ? "The live price could not be refreshed. Please try again."
              : "An authoritative price is temporarily unavailable.",
        });
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [complete, configuration, isCarriedOver, quantities, quoteCache, selections, signature]);

  function updateSingle(group: ProductConfigurationGroup, valueId: string | null) {
    setBasketFeedback(null);
    const requested = {
      ...selections,
      [group.code]: valueId ? [valueId] : [],
    };
    const next = reconcileConfigurationSelections(configuration, requested);
    setSelections(next);
    setQuantities((current) =>
      reconcileConfigurationQuantities(configuration, next, current),
    );
    onSelectionsChange?.(flattenSelectedOptionValueIds(configuration, next), {
      isInitial: false,
      isCarriedOver,
    });
  }

  function toggleMultiple(
    group: ProductConfigurationGroup,
    value: ProductConfigurationValue,
  ) {
    setBasketFeedback(null);
    const current = selections[group.code] ?? [];
    const requested = {
      ...selections,
      [group.code]: current.includes(value.id)
        ? current.filter((id) => id !== value.id)
        : [...current, value.id],
    };
    const next = reconcileConfigurationSelections(configuration, requested);
    setSelections(next);
    setQuantities((existing) =>
      reconcileConfigurationQuantities(configuration, next, existing),
    );
    onSelectionsChange?.(flattenSelectedOptionValueIds(configuration, next), {
      isInitial: false,
      isCarriedOver,
    });
  }

  function updateQuantity(valueId: string, quantity: number) {
    setBasketFeedback(null);
    const next = Math.max(1, Math.min(99, Math.trunc(quantity) || 1));
    setQuantities((current) => ({ ...current, [valueId]: next }));
  }

  const paidAdjustments =
    quote?.adjustments.filter((adjustment) => adjustment.totalPence > 0) ?? [];
  const upgradesTotalPence = paidAdjustments.reduce(
    (sum, a) => sum + a.totalPence,
    0,
  );

  async function addToBasket() {
    if (
      addInFlight.current ||
      !complete ||
      !quote ||
      configuration.product.availability !== "available"
    ) {
      setBasketFeedback({
        kind: "error",
        message: "Complete a valid, available configuration before adding it.",
      });
      return;
    }
    addInFlight.current = true;
    setAdding(true);
    setBasketFeedback(null);
    try {
      await Promise.resolve();
      const companionItems = quote.adjustments
        .filter((adjustment) => adjustment.kind === "wardrobe-addon")
        .map((adjustment) => {
          if (!adjustment.optionValueId || !adjustment.relatedProductId) {
            throw new BasketModelError(
              "A companion item could not be identified securely.",
            );
          }
          return {
            optionValueId: adjustment.optionValueId,
            productId: adjustment.relatedProductId,
            quantity: adjustment.quantity,
          };
        });
      const selectedIds = new Set(quote.selectedOptionValueIds);
      const selectionSnapshot = configuration.groups.flatMap((group) =>
        group.values
          .filter((value) => selectedIds.has(value.id))
          .map((value) => ({
            group: group.name,
            value: value.label,
            ...(quantities[value.id] ? { quantity: quantities[value.id] } : {}),
          })),
      );
      const resolvedImage = resolveProductImageForSelections(
        images ?? [],
        primaryImageUrl ?? null,
        quote.selectedOptionValueIds,
      );
      basket.add({
        productCode: configuration.product.code,
        selectedOptionValueIds: quote.selectedOptionValueIds,
        optionValueQuantities: quantities,
        quantity: productQuantity,
        companionItems,
        snapshot: {
          productName: configuration.product.name,
          canonicalPath,
          selections: selectionSnapshot,
          ...(resolvedImage.url ? { imageUrl: resolvedImage.url } : {}),
        },
      });
      setBasketFeedback({
        kind: "success",
        message: `${configuration.product.name} (x${productQuantity}) was added to your basket.`,
      });
    } catch (error) {
      setBasketFeedback({
        kind: "error",
        message:
          error instanceof BasketModelError
            ? error.message
            : "This configuration could not be added. Please try again.",
      });
    } finally {
      addInFlight.current = false;
      setAdding(false);
    }
  }

  return (
    <section
      aria-labelledby="configure-product-heading"
      className="rounded-2xl border border-[#EAE3D6] bg-white shadow-sm"
    >
      {/* 1. Editorial Pricing Header */}
      <div className="border-b border-[#EAE3D6] p-6 sm:p-8">
        {subcategory ? (
          <p className="break-words [overflow-wrap:anywhere] text-xs font-semibold tracking-wider text-[#8C5E35] uppercase">
            {subcategory}
          </p>
        ) : null}
        <h1
          id="configure-product-heading"
          className="mt-1 break-words [overflow-wrap:anywhere] font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#1A1816]"
        >
          {h1 || configuration.product.name}
        </h1>
        {shortDescription ? (
          <p className="mt-2.5 break-words [overflow-wrap:anywhere] text-xs sm:text-sm leading-relaxed text-[#706B65]">
            <RichInternalText text={shortDescription} />
          </p>
        ) : null}

        {/* Sculpted Live Price Display */}
        <div className="mt-5" aria-live="polite" aria-atomic="true">
          <div className="flex flex-wrap items-baseline gap-3">
            {quote ? (
              <p className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#1A1816]">
                {formatPence(quote.merchandiseSubtotalPence)}
              </p>
            ) : (
              <p className="font-serif text-2xl sm:text-3xl font-bold text-[#1A1816]">
                Calculating…
              </p>
            )}

            {quoteState === "loading" ? (
              <span className="text-xs font-medium text-[#8C5E35] animate-pulse">
                Updating live price…
              </span>
            ) : null}
          </div>

          {/* Surcharge & Breakdown in clean editorial micro-text */}
          {quote?.basePrice ? (
            upgradesTotalPence > 0 ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs sm:text-sm text-[#706B65]">
                <span>Base {formatPence(quote.basePrice.amountPence)}</span>
                <span className="text-[#DCD5C8]">•</span>
                <span>Includes {formatPence(upgradesTotalPence)} selected options</span>
              </p>
            ) : (
              <p className="mt-1.5 text-xs sm:text-sm text-[#706B65]">
                Starting from {formatPence(quote.basePrice.amountPence)}
              </p>
            )
          ) : null}
        </div>
      </div>

      {/* 2. Options Selection Body (Natural Page Flow - No Nested Scrollbar) */}
      <div className="space-y-8 p-6 sm:p-8">
        {configuration.groups.map((group) => {
          const selectedIds = selections[group.code] ?? [];
          const isColourGroup = group.name.toLowerCase().includes("colour");
          const isMaterialGroup = group.name.toLowerCase() === "material";
          const activeValue = group.values.find((val) =>
            selectedIds.includes(val.id),
          );

          // Multiple Selection (e.g. Matching Furniture)
          if (group.selectionMode === "multiple") {
            return (
              <fieldset key={group.id} className="min-w-0">
                <legend className="flex items-baseline justify-between w-full text-xs font-semibold tracking-wider text-[#1A1816] uppercase">
                  <span>{group.name}</span>
                  <span className="text-[11px] font-normal lowercase tracking-normal text-[#706B65]">
                    optional add-on
                  </span>
                </legend>
                <p className="mt-1 text-xs text-[#706B65]">
                  Select companion items to match your order.
                </p>
                <div className="mt-3.5 space-y-3">
                  {group.values.map((value) => {
                    const checked = selectedIds.includes(value.id);
                    const available = isConfigurationValueAvailable(
                      configuration,
                      value,
                      selections,
                    );
                    return (
                      <div
                        key={value.id}
                        className={`rounded-xl p-4 transition-all ${
                          checked
                            ? "bg-[#F4EFE6] border-2 border-[#8C5E35] text-[#1A1816] shadow-sm"
                            : "bg-white border border-[#EAE3D6] text-[#1A1816] hover:border-[#8C5E35]/60 hover:bg-[#FAF7F2]"
                        }`}
                      >
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            className="mt-1 size-4 accent-[#8C5E35]"
                            checked={checked}
                            disabled={!available}
                            onChange={() => toggleMultiple(group, value)}
                          />
                          <ValueLabel value={value} />
                        </label>
                        {checked ? (
                          <div className="mt-3 flex items-center justify-between border-t border-[#EAE3D6] pt-3">
                            <label
                              htmlFor={`quantity-${value.id}`}
                              className="text-xs font-medium text-[#706B65]"
                            >
                              Quantity
                            </label>
                            <input
                              id={`quantity-${value.id}`}
                              type="number"
                              min={1}
                              max={99}
                              inputMode="numeric"
                              className="w-20 rounded-lg border border-[#DCD5C8] bg-white px-3 py-1.5 text-center text-sm font-semibold text-[#1A1816] focus:border-[#8C5E35] focus:outline-none"
                              value={quantities[value.id] ?? 1}
                              onChange={(event) =>
                                updateQuantity(value.id, Number(event.target.value))
                              }
                            />
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            );
          }

          // Single Selection: Material Tabs
          if (isMaterialGroup) {
            const availableValues = group.values.filter((value) =>
              isConfigurationValueAvailable(configuration, value, selections),
            );
            return (
              <fieldset key={group.id} className="min-w-0">
                <legend className="flex items-baseline justify-between w-full text-xs font-semibold tracking-wider text-[#1A1816] uppercase">
                  <span>{group.name}</span>
                  <span className="text-[11px] font-medium tracking-normal text-[#8C5E35]">
                    {activeValue ? activeValue.label : "Choose Material"}
                  </span>
                </legend>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {group.values.map((value) => {
                    const isSelected = selectedIds.includes(value.id);
                    const available = availableValues.some((c) => c.id === value.id);
                    return (
                      <label
                        key={value.id}
                        className={
                          available
                            ? "relative cursor-pointer"
                            : "relative cursor-not-allowed opacity-50"
                        }
                      >
                        <input
                          type="radio"
                          name={group.code}
                          className="peer sr-only"
                          checked={isSelected}
                          disabled={!available}
                          onChange={() => updateSingle(group, value.id)}
                        />
                        <span
                          className={`flex min-h-11 items-center justify-center rounded-xl px-3 py-2 text-center text-xs font-semibold transition-all ${
                            isSelected
                              ? "bg-[#F4EFE6] border-2 border-[#8C5E35] text-[#1A1816] shadow-sm"
                              : "bg-white border border-[#EAE3D6] text-[#1A1816] hover:border-[#8C5E35]/60 hover:bg-[#FAF7F2]"
                          }`}
                        >
                          {value.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          }

          // Single Selection: Colour Swatches
          if (isColourGroup) {
            const availableValues = group.values.filter((value) =>
              isConfigurationValueAvailable(configuration, value, selections),
            );
            const displayedValues =
              group.name === "Material-linked Colour"
                ? availableValues
                : group.values;

            return (
              <fieldset key={group.id} className="min-w-0">
                <legend className="flex items-baseline justify-between w-full text-xs font-semibold tracking-wider text-[#1A1816] uppercase">
                  <span>Colour</span>
                  <span className="text-[11px] font-medium tracking-normal text-[#8C5E35]">
                    {activeValue ? activeValue.label : "Select Swatch"}
                  </span>
                </legend>
                <div className="mt-3.5 grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-3">
                  {displayedValues.map((value) => {
                    const isSelected = selectedIds.includes(value.id);
                    const available = availableValues.some((c) => c.id === value.id);
                    const swatchBg = getSwatchBackground(value.label) || "#C5C7CB";

                    return (
                      <label
                        key={value.id}
                        className={
                          available
                            ? "group relative flex cursor-pointer flex-col items-center"
                            : "group relative flex cursor-not-allowed flex-col items-center opacity-40"
                        }
                        title={value.label}
                      >
                        <input
                          type="radio"
                          name={group.code}
                          className="peer sr-only"
                          checked={isSelected}
                          disabled={!available}
                          onChange={() => updateSingle(group, value.id)}
                        />
                        <div
                          className="size-9 sm:size-10 rounded-full border border-black/15 shadow-2xs transition-all duration-200 peer-checked:ring-2 peer-checked:ring-[#8C5E35] peer-checked:ring-offset-2 peer-checked:ring-offset-white peer-checked:scale-110 group-hover:scale-105 flex items-center justify-center"
                          style={{ background: swatchBg }}
                        >
                          {isSelected ? (
                            <svg
                              className="size-3.5 text-white drop-shadow-md"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                              aria-hidden="true"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M4.5 12.75l6 6 9-13.5"
                              />
                            </svg>
                          ) : null}
                        </div>
                        <span className="mt-1.5 text-[10px] font-medium text-[#1A1816] peer-checked:font-bold peer-checked:text-[#8C5E35] text-center line-clamp-1 max-w-[4.2rem]">
                          {value.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          }

          // Single Selection: Tactile Cards (Size, Storage, Headboards, Mattresses)
          const availableValues = group.values.filter((value) =>
            isConfigurationValueAvailable(configuration, value, selections),
          );
          const hasNeutralValue = group.values.some((value) =>
            value.key.startsWith("no_"),
          );

          return (
            <fieldset key={group.id} className="min-w-0">
              <legend className="flex items-baseline justify-between w-full text-xs font-semibold tracking-wider text-[#1A1816] uppercase">
                <span>{group.name}</span>
                <span className="text-[11px] font-medium tracking-normal text-[#8C5E35]">
                  {activeValue ? activeValue.label : group.required ? "Required" : "Optional"}
                </span>
              </legend>

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {!group.required && !hasNeutralValue ? (
                  <label className="relative cursor-pointer">
                    <input
                      type="radio"
                      name={group.code}
                      className="peer sr-only"
                      checked={selectedIds.length === 0}
                      onChange={() => updateSingle(group, null)}
                    />
                    <span
                      className={`flex min-h-14 items-center justify-between rounded-xl p-3.5 text-xs font-medium transition-all ${
                        selectedIds.length === 0
                          ? "bg-[#F4EFE6] border-2 border-[#8C5E35] text-[#1A1816] shadow-sm"
                          : "bg-white border border-[#EAE3D6] text-[#1A1816] hover:border-[#8C5E35]/60 hover:bg-[#FAF7F2]"
                      }`}
                    >
                      <div className="flex items-center gap-3 pr-2 min-w-0">
                        {selectedIds.length === 0 ? (
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#8C5E35] text-white">
                            <svg
                              className="size-3"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                              aria-hidden="true"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M4.5 12.75l6 6 9-13.5"
                              />
                            </svg>
                          </span>
                        ) : (
                          <span className="size-5 shrink-0 rounded-full border border-[#DCD5C8] bg-white" />
                        )}
                        <span className="text-sm font-semibold leading-tight text-[#1A1816]">
                          {emptyChoiceLabel(group)}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-emerald-700">
                        Included
                      </span>
                    </span>
                  </label>
                ) : null}

                {group.values.map((value) => {
                  const isSelected = selectedIds.includes(value.id);
                  const available = availableValues.some(
                    (candidate) => candidate.id === value.id,
                  );
                  const dimension = getBedSizeDimension(value.label);

                  // Find adjustment surcharge if present in live quote
                  const adjustment = quote?.adjustments.find(
                    (a) => a.optionValueId === value.id || a.label === value.label,
                  );

                  return (
                    <label
                      key={value.id}
                      className={
                        available
                          ? "relative cursor-pointer"
                          : "relative cursor-not-allowed opacity-50"
                      }
                    >
                      <input
                        type="radio"
                        name={group.code}
                        className="peer sr-only"
                        checked={isSelected}
                        disabled={!available}
                        onChange={() => updateSingle(group, value.id)}
                      />
                      <span
                        className={`flex min-h-14 items-center justify-between rounded-xl p-3.5 text-xs font-medium transition-all ${
                          isSelected
                            ? "bg-[#F4EFE6] border-2 border-[#8C5E35] text-[#1A1816] shadow-sm"
                            : "bg-white border border-[#EAE3D6] text-[#1A1816] hover:border-[#8C5E35]/60 hover:bg-[#FAF7F2]"
                        } ${
                          !available
                            ? "peer-disabled:border-neutral-200 peer-disabled:bg-neutral-100 peer-disabled:text-neutral-400"
                            : ""
                        }`}
                      >
                        <div className="flex items-center gap-3 pr-2 min-w-0">
                          {isSelected ? (
                            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#8C5E35] text-white">
                              <svg
                                className="size-3"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={3}
                                aria-hidden="true"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M4.5 12.75l6 6 9-13.5"
                                />
                              </svg>
                            </span>
                          ) : (
                            <span className="size-5 shrink-0 rounded-full border border-[#DCD5C8] bg-white" />
                          )}

                          <span className="flex flex-col min-w-0">
                            <span className="text-sm font-semibold leading-tight text-[#1A1816]">
                              {value.label}
                            </span>
                            {dimension ? (
                              <span className="mt-0.5 text-[11px] text-[#706B65]">
                                {dimension}
                              </span>
                            ) : null}
                          </span>
                        </div>

                        {/* Surcharge Badge */}
                        {value.priceStatus === "included" ? (
                          <span className="shrink-0 text-[11px] font-medium text-emerald-700">
                            Included
                          </span>
                        ) : adjustment && adjustment.amountPence > 0 ? (
                          <span
                            className={`shrink-0 text-xs ${
                              isSelected
                                ? "text-[#8C5E35] font-semibold"
                                : "text-[#8C5E35] font-medium"
                            }`}
                          >
                            +{formatPence(adjustment.amountPence)}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>

      {/* 3. Conversion Area with Quantity Stepper & Add to Basket */}
      <div className="border-t border-[#EAE3D6] bg-[#FAF7F2] p-6 sm:p-8">
        <div aria-live="polite" aria-atomic="true">
          <p className="text-xs font-semibold tracking-wider text-[#706B65] uppercase">
            Order Summary
          </p>
          {quoteMessage ? (
            <p
              className={`mt-2 text-sm leading-5 ${
                quoteState === "error" ? "text-red-700 font-medium" : "text-[#706B65]"
              }`}
              role={quoteState === "error" ? "alert" : undefined}
            >
              {quoteMessage}
            </p>
          ) : null}
        </div>

        {quote ? (
          <dl className="mt-3 space-y-2 border-t border-[#EAE3D6] pt-4 text-xs sm:text-sm text-[#706B65]">
            <div className="flex justify-between gap-4">
              <dt>{quote.basePrice.label}</dt>
              <dd className="font-semibold text-[#1A1816]">{formatPence(quote.basePrice.amountPence)}</dd>
            </div>
            {paidAdjustments.map((adjustment) => (
              <div
                key={`${adjustment.sourceCode}-${adjustment.label}`}
                className="flex justify-between gap-4"
              >
                <dt>
                  {adjustment.label}
                  {adjustment.quantity > 1 ? ` × ${adjustment.quantity}` : ""}
                </dt>
                <dd className="shrink-0 font-semibold text-[#8C5E35]">+{formatPence(adjustment.totalPence)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-t border-[#EAE3D6] pt-3 font-serif text-base sm:text-lg font-bold text-[#1A1816]">
              <dt>Merchandise total</dt>
              <dd>{formatPence(quote.merchandiseSubtotalPence * productQuantity)}</dd>
            </div>
          </dl>
        ) : null}

        {/* Quantity Stepper & Full-width Add to Basket CTA */}
        <div className="mt-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#706B65]">
              Quantity
            </span>
            <div className="flex items-center rounded-full border border-[#DCD5C8] bg-white p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setProductQuantity((q) => Math.max(1, q - 1))}
                disabled={productQuantity <= 1}
                aria-label="Decrease quantity"
                className="flex size-7 items-center justify-center rounded-full text-sm font-semibold text-[#1A1816] transition hover:bg-[#FAF7F2] disabled:opacity-30 disabled:hover:bg-transparent"
              >
                −
              </button>
              <span className="w-8 text-center text-xs font-bold text-[#1A1816]" aria-live="polite">
                {productQuantity}
              </span>
              <button
                type="button"
                onClick={() => setProductQuantity((q) => Math.min(10, q + 1))}
                disabled={productQuantity >= 10}
                aria-label="Increase quantity"
                className="flex size-7 items-center justify-center rounded-full text-sm font-semibold text-[#1A1816] transition hover:bg-[#FAF7F2] disabled:opacity-30 disabled:hover:bg-transparent"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={addToBasket}
              disabled={
                adding ||
                quoteState !== "ready" ||
                configuration.product.availability !== "available"
              }
              className="flex min-h-12 flex-1 items-center justify-center gap-2.5 rounded-full bg-[#8C5E35] px-8 py-4 text-base font-semibold text-white shadow-md transition-all duration-200 hover:bg-[#724B2A] hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5E35] disabled:cursor-not-allowed disabled:bg-[#DCD5C8] disabled:text-[#706B65] disabled:shadow-none"
            >
              <svg
                className="h-5 w-5 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
                />
              </svg>
              <span>
                {configuration.product.availability !== "available"
                  ? "Currently unavailable"
                  : adding
                    ? "Adding to basket…"
                    : "Add to basket"}
              </span>
            </button>

            <WishlistToggleButton
              item={{
                slug: resolvedSlug,
                name: configuration.product.name,
                price:
                  quote?.merchandiseSubtotalPence ??
                  initialQuote?.merchandiseSubtotalPence ??
                  0,
                categoryPath: canonicalPath,
                section: section || subcategory,
                ...(primaryImageUrl ? { image: primaryImageUrl } : {}),
              }}
              variant="icon-action"
            />
          </div>
        </div>

        {/* Feedback Message */}
        <div className="min-h-6" aria-live="polite" aria-atomic="true">
          {basketFeedback ? (
            <p
              className={`mt-3 text-sm font-medium ${
                basketFeedback.kind === "error"
                  ? "text-red-700"
                  : "text-[#2B4336]"
              }`}
              role={basketFeedback.kind === "error" ? "alert" : "status"}
            >
              {basketFeedback.message}
            </p>
          ) : null}
        </div>

        {/* 4. Three-Point High-Trust Micro-List */}
        <ul className="mt-5 space-y-2.5 border-t border-[#EAE3D6] pt-5 text-xs text-[#2C2926]">
          <li className="flex items-center gap-2.5">
            <svg
              className="h-4 w-4 shrink-0 text-[#8C5E35]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
              />
            </svg>
            <span>Handcrafted in the UK to order</span>
          </li>

          <li className="flex items-center gap-2.5">
            <svg
              className="h-4 w-4 shrink-0 text-[#8C5E35]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.25V3.375c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v10.875"
              />
            </svg>
            <span>White Glove 2-Man room-of-choice delivery</span>
          </li>

          <li className="flex items-center gap-2.5">
            <svg
              className="h-4 w-4 shrink-0 text-[#8C5E35]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
              />
            </svg>
            <span>5-Year structural frame guarantee</span>
          </li>
        </ul>
      </div>

      {/* 5. Mobile Sticky Conversion Bar */}
      <div className="fixed bottom-0 inset-x-0 p-4 bg-[#FAF7F2]/95 backdrop-blur-md border-t border-[#EAE3D6] z-40 lg:hidden flex items-center justify-between gap-4 shadow-lg">
        <div className="min-w-0">
          <span className="block text-[10px] uppercase tracking-wider text-[#706B65] font-semibold">
            Configured Price
          </span>
          <span className="font-serif text-lg sm:text-xl font-bold text-[#1A1816] truncate block">
            {quote ? formatPence(quote.merchandiseSubtotalPence * productQuantity) : "Calculating…"}
          </span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <WishlistToggleButton
            item={{
              slug: resolvedSlug,
              name: configuration.product.name,
              price:
                quote?.merchandiseSubtotalPence ??
                initialQuote?.merchandiseSubtotalPence ??
                0,
              categoryPath: canonicalPath,
              section: section || subcategory,
              ...(primaryImageUrl ? { image: primaryImageUrl } : {}),
            }}
            variant="card-overlay"
          />
          <button
            type="button"
            onClick={addToBasket}
            disabled={
              adding ||
              quoteState !== "ready" ||
              configuration.product.availability !== "available"
            }
            className="rounded-full bg-[#8C5E35] px-6 py-2.5 text-xs font-semibold text-white shadow-md transition-all hover:bg-[#724B2A] disabled:cursor-not-allowed disabled:bg-[#DCD5C8] disabled:text-[#706B65] shrink-0"
          >
            {configuration.product.availability !== "available"
              ? "Unavailable"
              : adding
                ? "Adding…"
                : "Add to basket"}
          </button>
        </div>
      </div>
    </section>
  );
}

export function ProductConfiguratorSkeleton() {
  return (
    <section
      aria-label="Loading product configuration"
      aria-busy="true"
      className="rounded-2xl border border-[#EAE3D6] bg-white shadow-sm animate-pulse"
    >
      {/* 1. Header skeleton */}
      <div className="border-b border-[#EAE3D6] p-6 sm:p-8 space-y-3">
        <div className="h-3 w-24 rounded bg-[#E8E0D3]" />
        <div className="h-8 sm:h-10 w-3/4 rounded-lg bg-[#E8E0D3]" />
        <div className="h-4 w-full max-w-md rounded bg-[#F5EFE3]" />
        <div className="pt-2">
          <div className="h-9 w-32 rounded-lg bg-[#E8E0D3]" />
        </div>
      </div>

      {/* 2. Options body skeleton */}
      <div className="space-y-8 p-6 sm:p-8">
        {/* Group 1: Size pills */}
        <div className="space-y-3">
          <div className="flex justify-between">
            <div className="h-3.5 w-16 rounded bg-[#E8E0D3]" />
            <div className="h-3.5 w-20 rounded bg-[#F5EFE3]" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="h-12 rounded-xl bg-[#F5EFE3]" />
            <div className="h-12 rounded-xl bg-[#F5EFE3]" />
            <div className="h-12 rounded-xl bg-[#F5EFE3]" />
            <div className="h-12 rounded-xl bg-[#F5EFE3]" />
          </div>
        </div>

        {/* Group 2: Colour swatches */}
        <div className="space-y-3">
          <div className="flex justify-between">
            <div className="h-3.5 w-16 rounded bg-[#E8E0D3]" />
            <div className="h-3.5 w-24 rounded bg-[#F5EFE3]" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="h-11 rounded-xl bg-[#F5EFE3]" />
            <div className="h-11 rounded-xl bg-[#F5EFE3]" />
            <div className="h-11 rounded-xl bg-[#F5EFE3]" />
            <div className="h-11 rounded-xl bg-[#F5EFE3]" />
          </div>
        </div>

        {/* Group 3: Add-on/storage */}
        <div className="space-y-3">
          <div className="h-3.5 w-24 rounded bg-[#E8E0D3]" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="h-12 rounded-xl bg-[#F5EFE3]" />
            <div className="h-12 rounded-xl bg-[#F5EFE3]" />
          </div>
        </div>
      </div>

      {/* 3. Footer / CTA skeleton */}
      <div className="border-t border-[#EAE3D6] bg-[#FAF7F2]/60 p-6 sm:p-8 space-y-4">
        <div className="h-12 w-full rounded-full bg-[#E8E0D3]" />
      </div>
    </section>
  );
}
