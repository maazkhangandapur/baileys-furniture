import type { ReactNode } from "react";

import { Container } from "@/components/ui/container";

export type AuthPageShellProps = Readonly<{
  eyebrow?: string;
  title: string;
  description: string;
  maxWidth?: "md" | "lg";
  footer?: ReactNode;
  children: ReactNode;
}>;

export function AuthPageShell({
  eyebrow = "British Crafted Living",
  title,
  description,
  maxWidth = "md",
  footer,
  children,
}: AuthPageShellProps) {
  const widthClass = maxWidth === "lg" ? "max-w-lg" : "max-w-md";

  return (
    <main className="min-h-[80vh] bg-[#FAF7F2]">
      {/* British Heritage Green Header Crest */}
      <header className="border-b border-[#C8A45D]/35 bg-[#192721] py-10 text-center text-[#FAF7F2] sm:py-12">
        <Container>
          <div className={`mx-auto ${widthClass}`}>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
              {eyebrow}
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              {title}
            </h1>
            <div
              className="mx-auto mt-3.5 h-0.5 w-12 bg-[#C8A45D]"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm leading-relaxed text-[#DCD6CA]">
              {description}
            </p>
          </div>
        </Container>
      </header>

      {/* Warm Stone Framing + Crisp Form Card */}
      <section className="bg-[#EFEAE0]/55 py-10 sm:py-14">
        <Container>
          <div className={`mx-auto ${widthClass}`}>
            <div className="rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm sm:p-8">
              {children}

              {footer ? (
                <div className="mt-6 border-t border-[#D5CEC2]/80 pt-6 text-center">
                  {footer}
                </div>
              ) : null}
            </div>
          </div>
        </Container>
      </section>
    </main>
  );
}
