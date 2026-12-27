"use client";

import { Container } from "@/components/ui/container";

type RouteErrorProps = Readonly<{
  retry: () => void;
}>;

export function RouteError({ retry }: RouteErrorProps) {
  return (
    <section className="flex flex-1 items-center py-16 sm:py-24">
      <Container className="max-w-2xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-neutral-950">
          The catalogue could not be loaded
        </h1>
        <p className="mt-4 leading-7 text-neutral-700">
          Please try again. No order or account information has been affected.
        </p>
        <button
          className="mt-8 rounded-md bg-neutral-950 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800"
          onClick={retry}
          type="button"
        >
          Try again
        </button>
      </Container>
    </section>
  );
}
