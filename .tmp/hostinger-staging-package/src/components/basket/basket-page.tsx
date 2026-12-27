"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { useBasket } from "./basket-provider";
import type { BasketValidationResult } from "@/lib/basket/validate";

type BasketApiResponse =
  | Readonly<{ ok: true; basket: BasketValidationResult }>
  | Readonly<{
      ok: false;
      error: Readonly<{ code: string; message: string }>;
    }>;

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

function formatPence(value: number): string {
  return gbp.format(value / 100);
}

export function BasketPage() {
  const { basket, hydrated, updateQuantity, remove, clear } = useBasket();
  const requestSequence = useRef(0);
  const [response, setResponse] = useState<{
    key: string;
    basket: BasketValidationResult | null;
    error: string | null;
  }>({ key: "", basket: null, error: null });
  const requestBody = useMemo(
    () => ({
      lines: basket.lines.map((line) => ({
        productCode: line.productCode,
        selectedOptionValueIds: line.selectedOptionValueIds,
        optionValueQuantities: line.optionValueQuantities,
        quantity: line.quantity,
        companionItems: line.companionItems,
      })),
    }),
    [basket.lines],
  );
  const requestKey = JSON.stringify(requestBody);
  const currentResponse = response.key === requestKey ? response : null;
  const validation = currentResponse?.basket ?? null;
  const loading = hydrated && basket.lines.length > 0 && !currentResponse;

  useEffect(() => {
    if (!hydrated) return;
    if (basket.lines.length === 0) {
      requestSequence.current += 1;
      return;
    }
    const controller = new AbortController();
    const sequence = ++requestSequence.current;
    const timer = window.setTimeout(async () => {
      try {
        const result = await fetch("/api/basket/validate/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = (await result.json()) as BasketApiResponse;
        if (sequence !== requestSequence.current) return;
        if (!result.ok || !payload.ok) {
          setResponse({
            key: requestKey,
            basket: null,
            error: payload.ok
              ? "Your basket could not be verified."
              : payload.error.message,
          });
          return;
        }
        setResponse({ key: requestKey, basket: payload.basket, error: null });
      } catch {
        if (controller.signal.aborted || sequence !== requestSequence.current) return;
        setResponse({
          key: requestKey,
          basket: null,
          error: "Your basket could not be verified. Please try again.",
        });
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [basket.lines.length, hydrated, requestBody, requestKey]);

  if (!hydrated) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-neutral-600">
        Loading your basket…
      </div>
    );
  }

  if (basket.lines.length === 0) {
    return (
      <div className="rounded-3xl border border-stone-200 bg-white px-6 py-16 text-center sm:px-12">
        <p className="text-xs font-semibold tracking-[0.18em] text-amber-800 uppercase">
          Your basket
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
          Your basket is empty
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-neutral-600">
          Configure a product to add it here. Prices and availability are checked
          securely whenever you return.
        </p>
        <Link
          href="/"
          className="mt-7 inline-flex min-h-12 items-center rounded-xl bg-neutral-950 px-6 text-sm font-semibold text-white"
        >
          Browse furniture
        </Link>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby="basket-heading" className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-amber-800 uppercase">
              Secure guest basket
            </p>
            <h1
              id="basket-heading"
              className="mt-2 text-4xl font-semibold tracking-tight text-neutral-950"
            >
              Your basket
            </h1>
          </div>
          <button
            type="button"
            onClick={clear}
            className="min-h-11 rounded-lg px-3 text-sm font-semibold text-neutral-600 underline decoration-neutral-300 underline-offset-4 hover:text-neutral-950"
          >
            Clear basket
          </button>
        </div>

        <div className="mt-7 space-y-5">
          {basket.lines.map((line, index) => {
            const verified = validation?.lines[index] ?? null;
            const productName =
              verified?.product?.name ?? line.snapshot?.productName ?? line.productCode;
            const canonicalPath =
              verified?.product?.canonicalPath ?? line.snapshot?.canonicalPath;
            const selections = verified?.selections.length
              ? verified.selections
              : line.snapshot?.selections ?? [];
            const lineSignatureMatches =
              !verified?.signature || verified.signature === line.signature;
            const valid = Boolean(verified?.valid && lineSignatureMatches);
            return (
              <article
                key={line.signature}
                className="overflow-hidden rounded-2xl border border-stone-200 bg-white"
              >
                <div className="grid gap-5 p-5 sm:grid-cols-[8rem_minmax(0,1fr)] sm:p-6">
                  <div
                    role="img"
                    aria-label={`Image placeholder for ${productName}`}
                    className="flex aspect-[4/3] items-center justify-center rounded-xl bg-[radial-gradient(circle_at_30%_25%,#f5efe3_0%,#e0d6c8_100%)] px-3 text-center text-xs font-medium text-stone-600 sm:aspect-square"
                  >
                    Image coming soon
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        {canonicalPath ? (
                          <Link
                            href={canonicalPath}
                            className="text-xl font-semibold text-neutral-950 underline decoration-stone-300 underline-offset-4 hover:decoration-neutral-950"
                          >
                            {productName}
                          </Link>
                        ) : (
                          <h2 className="text-xl font-semibold text-neutral-950">
                            {productName}
                          </h2>
                        )}
                        <p className="mt-1 text-xs text-neutral-500">{line.productCode}</p>
                      </div>
                      {valid && verified?.quote ? (
                        <div className="text-right">
                          <p className="text-xs text-neutral-500">Verified line total</p>
                          <p className="mt-1 text-lg font-semibold text-neutral-950">
                            {formatPence(verified.quote.merchandiseSubtotalPence)}
                          </p>
                        </div>
                      ) : null}
                    </div>

                    {selections.length > 0 ? (
                      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                        {selections.map((selection, selectionIndex) => (
                          <div
                            key={`${selection.group}-${selection.value}-${selectionIndex}`}
                            className="flex gap-2"
                          >
                            <dt className="text-neutral-500">{selection.group}:</dt>
                            <dd className="font-medium text-neutral-800">
                              {selection.value}
                              {selection.quantity && selection.quantity > 1
                                ? ` × ${selection.quantity}`
                                : ""}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}

                    {valid && verified?.quote ? (
                      <p className="mt-4 text-sm text-neutral-600">
                        Configured product unit: {formatPence(verified.quote.merchandiseUnitTotalPence)}
                      </p>
                    ) : null}

                    {verified && (!verified.valid || !lineSignatureMatches) ? (
                      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3" role="alert">
                        <p className="text-sm font-semibold text-red-800">
                          This line needs attention
                        </p>
                        {(lineSignatureMatches
                          ? verified.errors
                          : [
                              {
                                code: "STALE_CONFIGURATION",
                                message: "This stored configuration no longer matches the catalogue.",
                              },
                            ]
                        ).map((error) => (
                          <p key={error.code} className="mt-1 text-sm text-red-700">
                            {error.message}
                          </p>
                        ))}
                        {canonicalPath ? (
                          <Link
                            href={canonicalPath}
                            className="mt-2 inline-block text-sm font-semibold text-red-800 underline"
                          >
                            Reconfigure product
                          </Link>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-4">
                      <div className="flex items-center gap-2">
                        <label
                          className="text-sm font-medium text-neutral-700"
                          htmlFor={`basket-quantity-${index}`}
                        >
                          Quantity
                        </label>
                        <button
                          type="button"
                          className="size-10 rounded-lg border border-neutral-300 text-lg disabled:text-neutral-300"
                          aria-label={`Decrease quantity of ${productName}`}
                          disabled={line.quantity <= 1}
                          onClick={() =>
                            updateQuantity(line.signature, line.quantity - 1)
                          }
                        >
                          −
                        </button>
                        <input
                          id={`basket-quantity-${index}`}
                          type="number"
                          min={1}
                          max={99}
                          inputMode="numeric"
                          value={line.quantity}
                          onChange={(event) => {
                            const next = Number(event.target.value);
                            if (Number.isInteger(next) && next >= 1 && next <= 99) {
                              updateQuantity(line.signature, next);
                            }
                          }}
                          className="h-10 w-16 rounded-lg border border-neutral-300 text-center text-sm font-semibold"
                        />
                        <button
                          type="button"
                          className="size-10 rounded-lg border border-neutral-300 text-lg disabled:text-neutral-300"
                          aria-label={`Increase quantity of ${productName}`}
                          disabled={line.quantity >= 99}
                          onClick={() =>
                            updateQuantity(line.signature, line.quantity + 1)
                          }
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(line.signature)}
                        className="min-h-10 text-sm font-semibold text-red-700 underline underline-offset-4"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <aside className="rounded-2xl border border-stone-200 bg-white p-6 lg:sticky lg:top-6">
        <h2 className="text-xl font-semibold text-neutral-950">Basket summary</h2>
        <div aria-live="polite" aria-atomic="true">
          {loading ? (
            <p className="mt-4 text-sm text-amber-800">Verifying current prices and availability…</p>
          ) : null}
          {currentResponse?.error ? (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
              {currentResponse.error}
            </p>
          ) : null}
          {validation?.merchandiseSubtotalPence !== null && validation ? (
            <div className="mt-5 flex items-baseline justify-between gap-4 border-y border-stone-200 py-4">
              <span className="font-medium text-neutral-700">Merchandise subtotal</span>
              <span className="text-2xl font-semibold text-neutral-950">
                {formatPence(validation.merchandiseSubtotalPence)}
              </span>
            </div>
          ) : (
            <div className="mt-5 border-y border-stone-200 py-4 text-sm text-neutral-600">
              A verified subtotal is not available.
            </div>
          )}
        </div>

        {validation ? (
          <div className="mt-5 rounded-xl bg-stone-100 p-4 text-sm leading-6 text-neutral-700">
            {validation.paymentState === "cod_eligible" ? (
              <p>All current basket items are eligible for Cash on Delivery.</p>
            ) : validation.paymentState === "advance_payment_only" ? (
              <p>
                Cash on Delivery is not available because at least one item requires
                advance payment. This basket will not be split automatically.
              </p>
            ) : validation.paymentState === "not_ready" ? (
              <p>Resolve or remove invalid items before this basket can proceed.</p>
            ) : null}
          </div>
        ) : null}

        {validation?.readyForCheckout ? (
          <Link
            href="/checkout/"
            aria-describedby="checkout-boundary-note"
            className="mt-5 flex min-h-12 w-full items-center justify-center rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white"
          >
            Continue to delivery details
          </Link>
        ) : (
          <button
            type="button"
            disabled
            aria-describedby="checkout-boundary-note"
            className="mt-5 min-h-12 w-full cursor-not-allowed rounded-xl bg-neutral-300 px-5 text-sm font-semibold text-neutral-600"
          >
            Resolve basket before checkout
          </button>
        )}
        <p id="checkout-boundary-note" className="mt-3 text-xs leading-5 text-neutral-500">
          You can review delivery and totals next. Order submission and payment
          collection are not available yet.
        </p>
      </aside>
    </div>
  );
}
