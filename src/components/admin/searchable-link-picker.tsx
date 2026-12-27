"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import {
  applyInternalLinkToText,
  filterInternalLinkOptions,
  type EditorInternalLinkOption,
  type TextareaSelectionRange,
} from "@/lib/admin/internal-link-picker";

export type { EditorInternalLinkOption, TextareaSelectionRange };

type SearchableLinkListProps = Readonly<{
  idPrefix: string;
  options: readonly EditorInternalLinkOption[];
  searchPlaceholder?: string;
  selectedPaths?: ReadonlySet<string>;
  autoFocus?: boolean;
  maxHeightClassName?: string;
  onSelect: (option: EditorInternalLinkOption) => void;
}>;

export function SearchableLinkList({
  idPrefix,
  options,
  searchPlaceholder = "Search product or category by name...",
  selectedPaths,
  autoFocus = false,
  maxHeightClassName = "max-h-56",
  onSelect,
}: SearchableLinkListProps) {
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [autoFocus]);

  const filtered = useMemo(
    () => filterInternalLinkOptions(options, query),
    [options, query],
  );

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      // Prevent pressing Enter inside the search filter from submitting the parent editor form.
      event.preventDefault();
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label htmlFor={`${idPrefix}-search`} className="sr-only">
          {searchPlaceholder}
        </label>
        <input
          ref={searchInputRef}
          id={`${idPrefix}-search`}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder={searchPlaceholder}
          className="w-full rounded-lg border border-[#EAE3D6] bg-white px-3 py-2 text-xs text-[#1A1816] placeholder:text-[#706B65] focus:border-[#8C5E35] focus:outline-hidden focus:ring-1 focus:ring-[#8C5E35]"
        />
        <span className="shrink-0 text-[11px] font-medium text-[#5C5751]">
          {filtered.length}/{options.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#EAE3D6] bg-white px-3 py-3 text-center text-xs text-[#5C5751]">
          No matching categories or products found.
        </p>
      ) : (
        <div
          role="listbox"
          aria-label="Matching storefront pages"
          className={`${maxHeightClassName} overflow-y-auto divide-y divide-[#EAE3D6]/70 rounded-lg border border-[#EAE3D6] bg-white`}
        >
          {filtered.map((option) => {
            const alreadyAdded = selectedPaths?.has(option.path) ?? false;
            return (
              <button
                key={`${option.kind ?? "link"}-${option.path}`}
                type="button"
                role="option"
                aria-selected={alreadyAdded}
                onClick={() => {
                  onSelect(option);
                }}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-[#FAF7F2] focus:bg-[#FAF7F2] focus:outline-hidden"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-semibold text-[#1A1816]">
                      {option.label}
                    </span>
                    {option.kind ? (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          option.kind === "category"
                            ? "bg-amber-50 text-amber-900 border border-amber-200/80"
                            : "bg-stone-100 text-stone-700 border border-stone-200"
                        }`}
                      >
                        {option.kind}
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate font-mono text-[11px] text-[#5C5751]">
                    {option.path}
                  </p>
                </div>

                {alreadyAdded ? (
                  <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
                    Added
                  </span>
                ) : (
                  <span className="shrink-0 text-[11px] font-semibold text-[#8C5E35]">
                    Select →
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

type DescriptionLinkToolbarProps = Readonly<{
  fieldId: string;
  fieldLabel: string;
  value: string;
  selection: TextareaSelectionRange;
  availableLinkTargets: readonly EditorInternalLinkOption[];
  onApplyLink: (nextValue: string, nextCursor: number) => void;
  onCancelFocusRestore?: () => void;
}>;

export function DescriptionLinkToolbar({
  fieldId,
  fieldLabel,
  value,
  selection,
  availableLinkTargets,
  onApplyLink,
  onCancelFocusRestore,
}: DescriptionLinkToolbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [lockedSelection, setLockedSelection] =
    useState<TextareaSelectionRange>(selection);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleDocumentMouseDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleDocumentMouseDown);
    return () =>
      document.removeEventListener("mousedown", handleDocumentMouseDown);
  }, [isOpen]);

  const liveHasHighlight = selection.end > selection.start;
  const activeSelection = isOpen ? lockedSelection : selection;
  const highlightedSnippet =
    activeSelection.end > activeSelection.start
      ? value.slice(activeSelection.start, activeSelection.end)
      : "";
  const previewLabel =
    highlightedSnippet.trim().length > 28
      ? `${highlightedSnippet.trim().slice(0, 28)}…`
      : highlightedSnippet.trim();

  function handleOpenToggle() {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setLockedSelection(selection);
    setIsOpen(true);
  }

  function handleClose() {
    setIsOpen(false);
    onCancelFocusRestore?.();
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      handleClose();
    }
  }

  function handlePickTarget(target: EditorInternalLinkOption) {
    const { nextText, nextCursor } = applyInternalLinkToText(
      value,
      lockedSelection,
      target,
    );
    setIsOpen(false);
    onApplyLink(nextText, nextCursor);
  }

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={fieldId}
          className="block text-xs font-semibold uppercase tracking-wide text-[#5C5751]"
        >
          {fieldLabel}
        </label>

        {availableLinkTargets.length > 0 && (
          <div className="flex items-center gap-2">
            {liveHasHighlight && !isOpen ? (
              <span className="hidden text-[11px] font-medium text-[#724B2A] sm:inline">
                Selected:{" "}
                <span className="font-semibold">
                  &ldquo;{value.slice(selection.start, selection.end).trim().slice(0, 28)}
                  {value.slice(selection.start, selection.end).trim().length > 28
                    ? "…"
                    : ""}
                  &rdquo;
                </span>
              </span>
            ) : null}

            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`${fieldId}-link-popover`}
              onClick={handleOpenToggle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#8C5E35] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#724B2A] transition-colors hover:bg-[#8C5E35] hover:text-white"
            >
              <span>Link Selected Text</span>
            </button>
          </div>
        )}
      </div>

      {isOpen && (
        <div
          id={`${fieldId}-link-popover`}
          role="dialog"
          aria-label={`Insert internal link into ${fieldLabel}`}
          className="mt-2 rounded-xl border border-[#8C5E35]/40 bg-[#FAF7F2] p-3.5 shadow-md space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE3D6] pb-2">
            <p className="text-xs text-[#1A1816]">
              {highlightedSnippet.trim() ? (
                <>
                  Wrapping selected text:{" "}
                  <span className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#724B2A] border border-[#EAE3D6]">
                    &ldquo;{previewLabel}&rdquo;
                  </span>
                </>
              ) : (
                <span className="text-[#5C5751]">
                  No text highlighted — will insert{" "}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-[#1A1816]">
                    [Target Title](/path/)
                  </code>{" "}
                  at cursor.
                </span>
              )}
            </p>

            <button
              type="button"
              onClick={handleClose}
              className="rounded-md border border-[#EAE3D6] bg-white px-2.5 py-1 text-xs font-semibold text-[#5C5751] transition-colors hover:border-[#1A1816] hover:text-[#1A1816]"
            >
              Cancel
            </button>
          </div>

          <SearchableLinkList
            idPrefix={`${fieldId}-popover`}
            options={availableLinkTargets}
            autoFocus
            onSelect={handlePickTarget}
          />
        </div>
      )}
    </div>
  );
}
