import { Container } from "@/components/ui/container";

export default function ProductLoading() {
  return (
    <div className="bg-[#faf9f6] py-8 sm:py-12" aria-label="Loading product">
      <Container>
        <div className="h-5 w-56 animate-pulse rounded bg-stone-200" />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(22rem,0.92fr)] lg:gap-12">
          <div>
            <div className="aspect-[4/3] animate-pulse rounded-3xl bg-stone-200" />
            <div className="mt-8 h-4 w-32 animate-pulse rounded bg-stone-200" />
            <div className="mt-4 h-12 w-4/5 animate-pulse rounded bg-stone-200" />
            <div className="mt-5 h-6 w-full max-w-2xl animate-pulse rounded bg-stone-200" />
          </div>
          <div className="h-[38rem] animate-pulse rounded-2xl border border-stone-200 bg-white" />
        </div>
      </Container>
    </div>
  );
}
