import type { ReactNode } from "react";
import Link from "next/link";

import {
  Breadcrumbs,
  type BreadcrumbItem,
} from "@/components/catalogue/breadcrumbs";
import { Container } from "@/components/ui/container";

export type InfoPageShellProps = Readonly<{
  eyebrow?: string;
  title: string;
  lastUpdated?: string;
  breadcrumbs?: readonly BreadcrumbItem[];
  children: ReactNode;
}>;

export function InfoPageShell({
  eyebrow = "Customer Information",
  title,
  lastUpdated,
  breadcrumbs,
  children,
}: InfoPageShellProps) {
  return (
    <main className="min-h-[70vh] bg-[#FAF7F2]">
      {/* British Heritage Green Top Header Band */}
      <header className="border-b border-[#C8A45D]/35 bg-[#192721] py-10 text-[#FAF7F2] sm:py-14">
        <Container>
          <div className="mx-auto max-w-3xl">
            {breadcrumbs && breadcrumbs.length > 0 ? (
              <div className="mb-5">
                <Breadcrumbs items={breadcrumbs} variant="dark" />
              </div>
            ) : null}

            <div className="text-center sm:text-left">
              {eyebrow ? (
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
                  {eyebrow}
                </p>
              ) : null}
              <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                {title}
              </h1>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
                <div className="h-0.5 w-12 bg-[#C8A45D]" aria-hidden="true" />
                {lastUpdated ? (
                  <span className="text-xs font-medium text-[#DCD6CA]">
                    Last updated: {lastUpdated}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </Container>
      </header>

      {/* Content Canvas */}
      <section className="py-10 sm:py-14">
        <Container>
          <div className="mx-auto max-w-3xl">
            <article className="rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm sm:p-10">
              {children}
            </article>
          </div>
        </Container>
      </section>

      {/* Warm Stone Policy Navigation Band */}
      <section className="border-t border-[#D8D0C2] bg-[#EFEAE0] py-7">
        <Container>
          <nav
            aria-label="Customer Care & Policy Links"
            className="mx-auto flex max-w-3xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#192721] transition-colors hover:text-[#9A7B3E]"
            >
              <span aria-hidden="true">&larr;</span>
              <span>Return to Storefront</span>
            </Link>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[#3D3832]">
              <Link
                href="/faq/"
                className="transition-colors hover:text-[#141F1A] hover:underline"
              >
                FAQs
              </Link>
              <Link
                href="/returns/"
                className="transition-colors hover:text-[#141F1A] hover:underline"
              >
                Returns Policy
              </Link>
              <Link
                href="/terms/"
                className="transition-colors hover:text-[#141F1A] hover:underline"
              >
                Terms &amp; Conditions
              </Link>
              <Link
                href="/privacy-policy/"
                className="transition-colors hover:text-[#141F1A] hover:underline"
              >
                Privacy Policy
              </Link>
            </div>
          </nav>
        </Container>
      </section>
    </main>
  );
}
