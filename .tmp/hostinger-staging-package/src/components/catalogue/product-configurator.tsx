"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useBasket } from "@/components/basket/basket-provider";
import { BasketModelError } from "@/lib/basket/model";
import {
  configurationRequestSignature,
  createInitialConfigurationSelections,
  flattenSelectedOptionValueIds,
  isConfigurationComplete,
  isConfigurationValueAvailable,
  reconcileConfigurationQuantities,
  reconcileConfigurationSelections,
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

function ValueLabel({ value }: Readonly<{ value: ProductConfigurationValue }>) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="font-medium text-neutral-950">{value.label}</span>
      {value.priceStatus === "included" ? (
        <span className="mt-0.5 text-xs text-neutral-500">Included</span>
      ) : null}
    </span>
  );
}

export function ProductConfigurator({
  configuration,
  initialQuote,
  canonicalPath,
}: ProductConfiguratorProps) {
  const basket = useBasket();
  const initialSelections = useMemo(
    () => createInitialConfigurationSelections(configuration),
    [configuration],
  );
  const [selections, setSelections] =
    useState<ConfigurationSelections>(initialSelections);
  const [quantities, setQuantities] = useState<ConfigurationQuantities>({});
  const requestSequence = useRef(0);
  const addInFlight = useRef(false);
  const initialSignature = useMemo(
    () =>
      configurationRequestSignature(
        configuration,
        initialSelections,
        {},
      ),
    [configuration, initialSelections],
  );
  const [quoteCache, setQuoteCache] = useState(
    () => new Map<string, ProductPricingResult>(
      initialQuote ? [[initialSignature, initialQuote]] : [],
    ),
  );
  const [quoteResponse, setQuoteResponse] = useState<{
    signature: string;
    quote: ProductPricingResult | null;
    error: string | null;
  }>({
    signature: initialSignature,
    quote: initialQuote,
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

    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/pricing/quote", {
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
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [complete, configuration, quantities, quoteCache, selections, signature]);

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
  }

  function updateQuantity(valueId: string, quantity: number) {
    setBasketFeedback(null);
    const next = Math.max(1, Math.min(99, Math.trunc(quantity) || 1));
    setQuantities((current) => ({ ...current, [valueId]: next }));
  }

  const paidAdjustments =
    quote?.adjustments.filter((adjustment) => adjustment.totalPence > 0) ?? [];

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
      basket.add({
        productCode: configuration.product.code,
        selectedOptionValueIds: quote.selectedOptionValueIds,
        optionValueQuantities: quantities,
        quantity: 1,
        companionItems,
        snapshot: {
          productName: configuration.product.name,
          canonicalPath,
          selections: selectionSnapshot,
        },
      });
      setBasketFeedback({
        kind: "success",
        message: `${configuration.product.name} was added to your basket.`,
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
      className="rounded-2xl border border-neutral-200 bg-white shadow-[0_18px_50px_rgba(23,23,23,0.08)]"
    >
      <div className="border-b border-neutral-200 px-5 py-5 sm:px-7">
        <p className="text-xs font-semibold tracking-[0.18em] text-amber-800 uppercase">
          Configure your product
        </p>
        <h2
          id="configure-product-heading"
          className="mt-2 text-2xl font-semibold tracking-tight text-neutral-950"
        >
          Choose your options
        </h2>
        <p className="mt-2 text-sm leading-6 text-neutral-600">
          Prices are recalculated securely from the catalogue after every change.
        </p>
      </div>

      <div className="max-h-none space-y-7 px-5 py-6 sm:px-7 lg:max-h-[62vh] lg:overflow-y-auto">
        {configuration.groups.map((group) => {
          const selectedIds = selections[group.code] ?? [];
          if (group.selectionMode === "multiple") {
            return (
              <fieldset key={group.id} className="min-w-0">
                <legend className="text-sm font-semibold text-neutral-950">
                  {group.name}
                </legend>
                <p className="mt-1 text-xs leading-5 text-neutral-500">
                  Optional. Each selected companion item has its own quantity.
                </p>
                <div className="mt-3 space-y-3">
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
                        className="rounded-xl border border-neutral-200 bg-neutral-50 p-3"
                      >
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            className="mt-1 size-4 accent-neutral-950"
                            checked={checked}
                            disabled={!available}
                            onChange={() => toggleMultiple(group, value)}
                          />
                          <ValueLabel value={value} />
                        </label>
                        {checked ? (
                          <div className="mt-3 flex items-center justify-between border-t border-neutral-200 pt-3">
                            <label
                              htmlFor={`quantity-${value.id}`}
                              className="text-xs font-medium text-neutral-600"
                            >
                              Quantity
                            </label>
                            <input
                              id={`quantity-${value.id}`}
                              type="number"
                              min={1}
                              max={99}
                              inputMode="numeric"
                              className="w-20 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-center text-sm font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none"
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

          const availableValues = group.values.filter((value) =>
            isConfigurationValueAvailable(configuration, value, selections),
          );
          const displayedValues =
            group.name === "Material-linked Colour"
              ? availableValues
              : group.values;
          const hasNeutralValue = group.values.some((value) =>
            value.key.startsWith("no_"),
          );

          return (
            <fieldset key={group.id} className="min-w-0">
              <legend className="flex items-baseline gap-2 text-sm font-semibold text-neutral-950">
                {group.name}
                {group.required ? (
                  <span className="text-xs font-normal text-neutral-500">Required</span>
                ) : (
                  <span className="text-xs font-normal text-neutral-500">Optional</span>
                )}
              </legend>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {!group.required && !hasNeutralValue ? (
                  <label className="relative cursor-pointer">
                    <input
                      type="radio"
                      name={group.code}
                      className="peer sr-only"
                      checked={selectedIds.length === 0}
                      onChange={() => updateSingle(group, null)}
                    />
                    <span className="flex min-h-12 items-center rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-700 transition peer-checked:border-neutral-950 peer-checked:bg-neutral-950 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-neutral-950">
                      {emptyChoiceLabel(group)}
                    </span>
                  </label>
                ) : null}
                {displayedValues.map((value) => {
                  const available = availableValues.some(
                    (candidate) => candidate.id === value.id,
                  );
                  return (
                    <label
                      key={value.id}
                      className={available ? "relative cursor-pointer" : "relative cursor-not-allowed"}
                    >
                      <input
                        type="radio"
                        name={group.code}
                        className="peer sr-only"
                        checked={selectedIds.includes(value.id)}
                        disabled={!available}
                        onChange={() => updateSingle(group, value.id)}
                      />
                      <span className="flex min-h-12 items-center rounded-xl border border-neutral-300 px-3 py-2 text-sm text-neutral-700 transition peer-checked:border-neutral-950 peer-checked:bg-neutral-950 peer-checked:text-white peer-disabled:bg-neutral-100 peer-disabled:text-neutral-400 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-neutral-950">
                        {value.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>

      <div className="border-t border-neutral-200 bg-neutral-50 px-5 py-6 sm:px-7">
        <div aria-live="polite" aria-atomic="true">
          <p className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            Current configured price
          </p>
          {quote ? (
            <p className="mt-1 text-3xl font-semibold tracking-tight text-neutral-950">
              {formatPence(quote.merchandiseSubtotalPence)}
            </p>
          ) : (
            <p className="mt-2 text-sm font-medium text-neutral-700">
              Price unavailable
            </p>
          )}
          {quoteState === "loading" ? (
            <p className="mt-2 text-sm text-amber-800">Updating price…</p>
          ) : null}
          {quoteMessage ? (
            <p
              className={`mt-2 text-sm leading-5 ${
                quoteState === "error" ? "text-red-700" : "text-neutral-600"
              }`}
              role={quoteState === "error" ? "alert" : undefined}
            >
              {quoteMessage}
            </p>
          ) : null}
        </div>

        {quote ? (
          <dl className="mt-5 space-y-2 border-t border-neutral-200 pt-4 text-sm">
            <div className="flex justify-between gap-4 text-neutral-600">
              <dt>{quote.basePrice.label}</dt>
              <dd>{formatPence(quote.basePrice.amountPence)}</dd>
            </div>
            {paidAdjustments.map((adjustment) => (
              <div
                key={`${adjustment.sourceCode}-${adjustment.label}`}
                className="flex justify-between gap-4 text-neutral-600"
              >
                <dt>
                  {adjustment.label}
                  {adjustment.quantity > 1 ? ` × ${adjustment.quantity}` : ""}
                </dt>
                <dd className="shrink-0">+{formatPence(adjustment.totalPence)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-t border-neutral-200 pt-3 font-semibold text-neutral-950">
              <dt>Merchandise total</dt>
              <dd>{formatPence(quote.merchandiseSubtotalPence)}</dd>
            </div>
          </dl>
        ) : null}

        <p className="mt-4 text-xs leading-5 text-neutral-500">
          Merchandise only. Delivery, assembly and payment charges are not included.
        </p>
        <button
          type="button"
          onClick={addToBasket}
          disabled={
            adding ||
            quoteState !== "ready" ||
            configuration.product.availability !== "available"
          }
          className="mt-5 flex min-h-12 w-full items-center justify-center rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
        >
          {configuration.product.availability !== "available"
            ? "Currently unavailable"
            : adding
              ? "Adding…"
              : "Add to basket"}
        </button>
        <div className="min-h-6" aria-live="polite" aria-atomic="true">
          {basketFeedback ? (
            <p
              className={`mt-3 text-sm ${
                basketFeedback.kind === "error"
                  ? "text-red-700"
                  : "text-emerald-700"
              }`}
              role={basketFeedback.kind === "error" ? "alert" : "status"}
            >
              {basketFeedback.message}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
