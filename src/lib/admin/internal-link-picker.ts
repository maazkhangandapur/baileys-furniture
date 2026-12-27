export type EditorInternalLinkOption = Readonly<{
  label: string;
  path: string;
  kind?: "category" | "product";
}>;

export type TextareaSelectionRange = Readonly<{
  start: number;
  end: number;
  hasCursor: boolean;
}>;

/**
 * Filters category/product internal link options case-insensitively across
 * label, relative path, and kind (`category` / `product`).
 */
export function filterInternalLinkOptions(
  options: readonly EditorInternalLinkOption[],
  query: string,
): readonly EditorInternalLinkOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return options;

  return options.filter((option) => {
    const label = option.label.toLowerCase();
    const path = option.path.toLowerCase();
    const kind = option.kind?.toLowerCase() ?? "";
    return (
      label.includes(normalized) ||
      path.includes(normalized) ||
      kind.includes(normalized)
    );
  });
}

/**
 * Applies a WordPress-style internal link insertion into a plain/markdown
 * string, wrapping highlighted text `[Highlighted Text](/path/)` in-place
 * or inserting `[Target Label](/path/)` at the cursor / end of text.
 */
export function applyInternalLinkToText(
  text: string,
  selection: TextareaSelectionRange,
  target: Pick<EditorInternalLinkOption, "label" | "path">,
): { nextText: string; nextCursor: number } {
  const safeStart = Math.max(0, Math.min(selection.start, text.length));
  const safeEnd = Math.max(safeStart, Math.min(selection.end, text.length));

  if (safeEnd > safeStart) {
    const selectedText = text.slice(safeStart, safeEnd);
    const anchor =
      selectedText.trim().length > 0 ? selectedText : target.label;
    const markdownLink = `[${anchor}](${target.path})`;
    const nextText =
      text.slice(0, safeStart) + markdownLink + text.slice(safeEnd);
    return {
      nextText,
      nextCursor: safeStart + markdownLink.length,
    };
  }

  const insertPos = selection.hasCursor ? safeStart : text.length;
  const markdownLink = `[${target.label}](${target.path})`;
  const needsLeadingSpace =
    insertPos === text.length &&
    text.length > 0 &&
    !/[\s\n(]$/.test(text.slice(0, insertPos));
  const inserted = `${needsLeadingSpace ? " " : ""}${markdownLink}`;
  const nextText =
    text.slice(0, insertPos) + inserted + text.slice(insertPos);

  return {
    nextText,
    nextCursor: insertPos + inserted.length,
  };
}
