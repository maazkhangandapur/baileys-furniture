"use client";

import { useEffect } from "react";
import Link from "next/link";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary({ error, reset }: ErrorProps) {
  useEffect(() => {
    console.error("Root error boundary caught an error:", error);
  }, [error]);

  return (
    <main className="flex min-h-[80vh] items-center justify-center bg-[#FAF7F2] px-4 py-16 sm:py-24">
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
          British Crafted Living
        </p>
        <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight text-[#1A1816] sm:text-4xl">
          Something Went Wrong
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#2C2926]/75">
          We apologize for the inconvenience. An unexpected issue prevented this
          page from loading properly. Please try again or return to the showroom.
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
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EAE3D6] bg-white px-6 text-sm font-semibold text-[#1A1816] transition hover:bg-[#FAF7F2]"
          >
            Return to Home
          </Link>
        </div>

        <div className="mt-8 border-t border-[#EAE3D6] pt-6 text-xs text-[#2C2926]/75">
          <p>
            Need assistance? Please contact our customer support team at{" "}
            <a
              href="mailto:support@baileysfurniture.co.uk"
              className="font-medium text-[#8C5E35] underline underline-offset-2 transition hover:text-[#724B29]"
            >
              support@baileysfurniture.co.uk
            </a>
          </p>
          {error.digest ? (
            <p className="mt-2 font-mono text-[11px] text-[#2C2926]/50">
              Error Reference: {error.digest}
            </p>
          ) : null}
        </div>
      </div>
    </main>
  );
}
