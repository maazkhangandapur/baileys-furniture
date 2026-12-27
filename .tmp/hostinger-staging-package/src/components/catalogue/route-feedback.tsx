import Link from "next/link";

import { Container } from "@/components/ui/container";

export function CatalogueNotFound({ resource }: { resource: string }) {
  return (
    <section className="flex flex-1 items-center py-16 sm:py-24">
      <Container className="max-w-2xl text-center">
        <p className="text-sm font-medium tracking-widest text-neutral-600 uppercase">
          404
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
          {resource} not found
        </h1>
        <p className="mt-4 leading-7 text-neutral-700">
          This catalogue page is unavailable or is not published.
        </p>
        <Link
          className="mt-8 inline-flex rounded-md bg-neutral-950 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800"
          href="/"
        >
          Return home
        </Link>
      </Container>
    </section>
  );
}
