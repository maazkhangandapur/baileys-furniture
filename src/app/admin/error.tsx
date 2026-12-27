"use client";

import { useEffect } from "react";
import Link from "next/link";

interface AdminErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function AdminErrorBoundary({ error, reset }: AdminErrorProps) {
  useEffect(() => {
    console.error("Admin error boundary caught an error:", error);
  }, [error]);

  return (
    <main className="flex min-h-[75vh] items-center justify-center bg-[#FAF7F2] px-4 py-16">
      <div className="w-full max-w-lg rounded-3xl border border-[#EAE3D6] bg-white p-8 text-center shadow-xs sm:p-10">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-[#EAE3D6] bg-[#F5EFE6] text-[#8C5E35]">
          <svg
            className="h-8 w-8"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.75}
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
            />
          </svg>
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8C5E35]">
          Baileys Store Administration
        </p>
        <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight text-[#1A1816]">
          Admin View Encountered an Error
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#2C2926]/75">
          An unexpected issue prevented this administration view from completing.
          No partial changes were committed. Retry the view or return to the
          Orders Dashboard.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#8C5E35] px-6 text-sm font-semibold text-white shadow-xs transition hover:bg-[#724B29]"
          >
            Try Again
          </button>
          <Link
            href="/admin/orders/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EAE3D6] bg-white px-6 text-sm font-semibold text-[#1A1816] transition hover:bg-[#FAF7F2]"
          >
            Back to Orders Dashboard
          </Link>
        </div>

        <div className="mt-6 flex justify-center gap-4 text-xs text-[#2C2926]/70">
          <Link
            href="/admin/"
            className="font-medium text-[#8C5E35] underline underline-offset-2 hover:text-[#724B29]"
          >
            Admin Overview
          </Link>
          <Link
            href="/admin/catalogue/"
            className="font-medium text-[#8C5E35] underline underline-offset-2 hover:text-[#724B29]"
          >
            Catalogue & Pricing
          </Link>
          <Link
            href="/admin/delivery-zones/"
            className="font-medium text-[#8C5E35] underline underline-offset-2 hover:text-[#724B29]"
          >
            Delivery Zones
          </Link>
        </div>

        {error.digest ? (
          <p className="mt-6 border-t border-[#EAE3D6] pt-4 font-mono text-[11px] text-[#2C2926]/50">
            Error Reference: {error.digest}
          </p>
        ) : null}
      </div>
    </main>
  );
}
