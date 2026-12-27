"use client";

import Link from "next/link";

import { useBasket } from "./basket-provider";

export function BasketLink() {
  const { hydrated, itemCount } = useBasket();
  return (
    <Link
      href="/basket/"
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-neutral-300 px-4 text-sm font-semibold text-neutral-800 transition hover:border-neutral-950 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
      aria-label={`Basket${hydrated ? `, ${itemCount} item${itemCount === 1 ? "" : "s"}` : ""}`}
    >
      Basket
      <span
        className="inline-flex min-w-6 items-center justify-center rounded-full bg-neutral-950 px-1.5 py-0.5 text-xs text-white"
        aria-hidden="true"
      >
        {hydrated ? itemCount : "–"}
      </span>
    </Link>
  );
}
