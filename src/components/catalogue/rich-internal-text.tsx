import Link from "next/link";
import { Fragment } from "react";

import { parseSafeInternalLinks } from "@/lib/seo/internal-links";

type RichInternalTextProps = Readonly<{
  text: string;
  linkClassName?: string;
}>;

const DEFAULT_LINK_CLASS_NAME =
  "font-medium text-[#724B2A] underline decoration-[#8C5E35]/60 underline-offset-4 transition-colors hover:text-[#1A1816] hover:decoration-[#1A1816]";

/**
 * Renders plain text alongside XSS-safe Next.js internal `<Link>` elements
 * parsed from `[Anchor Text](/valid-path/)` markdown tokens.
 */
export function RichInternalText({
  text,
  linkClassName = DEFAULT_LINK_CLASS_NAME,
}: RichInternalTextProps) {
  if (!text) return null;

  const tokens = parseSafeInternalLinks(text);
  return (
    <>
      {tokens.map((token, index) =>
        token.type === "link" ? (
          <Link
            key={`${index}-${token.href}`}
            href={token.href}
            className={linkClassName}
          >
            {token.label}
          </Link>
        ) : (
          <Fragment key={index}>{token.value}</Fragment>
        ),
      )}
    </>
  );
}
