import { Container } from "@/components/ui/container";

export default function Home() {
  return (
    <section
      aria-labelledby="home-heading"
      className="flex flex-1 items-center py-16 sm:py-24"
    >
      <Container className="text-center">
        <p className="text-sm font-medium tracking-widest text-neutral-600 uppercase">
          Application status
        </p>
        <h1
          id="home-heading"
          className="mt-3 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-5xl"
        >
          Baileys Furniture
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-neutral-700 sm:text-lg">
          The storefront foundation is up and running.
        </p>
      </Container>
    </section>
  );
}
