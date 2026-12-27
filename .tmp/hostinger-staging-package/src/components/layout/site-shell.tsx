import type { ReactNode } from "react";
import Link from "next/link";

import { BasketLink } from "@/components/basket/basket-link";
import { Container } from "@/components/ui/container";

type SiteShellProps = Readonly<{
  children: ReactNode;
}>;

export function SiteShell({ children }: SiteShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-neutral-200 bg-white">
        <Container className="flex min-h-16 items-center justify-between gap-4">
          <Link
            className="text-lg font-semibold tracking-tight text-neutral-950"
            href="/"
          >
            Baileys Furniture
          </Link>
          <div className="flex items-center gap-5">
            <Link
              href="/track-order/"
              className="text-xs font-semibold uppercase tracking-wider text-neutral-600 hover:text-neutral-950 transition-colors"
            >
              Track Order
            </Link>
            <BasketLink />
          </div>
        </Container>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="border-t border-neutral-200 py-8 text-sm text-neutral-600">
        <Container className="flex flex-wrap items-center justify-between gap-4">
          <p>© 2026 Baileys Furniture. Quality beds & sofas.</p>
          <div className="flex items-center gap-6 text-xs font-medium">
            <Link
              href="/track-order/"
              className="hover:text-neutral-950 transition-colors"
            >
              Track Order
            </Link>
            <Link
              href="/admin/orders/"
              className="text-neutral-400 hover:text-neutral-700 transition-colors"
            >
              Store Administration
            </Link>
          </div>
        </Container>
      </footer>
    </div>
  );
}
