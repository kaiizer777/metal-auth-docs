"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { useDocsUI } from "@/docs-ui-context";
import { NAV_SECTIONS, type NavIconId } from "@/nav";
import { PREPARED_SEARCH_INDEX, QUICK_SUGGESTIONS } from "@/search-index";
import { getTocHeadingsForPath } from "@/toc-index";
import {
  computeScrollProgress,
  isScrolledToBottom,
  normalizeTocHeadings,
  resolveBreadcrumbs,
  resolvePager,
  resolveTocBootSnapshot,
  searchDocs,
  selectActiveTocHeading,
  shouldRestoreDocumentSnapshot,
  stepActiveIndex,
  type SearchLink,
  type SearchResult,
  type TextRange,
  type TocBootSnapshot,
  type TocHeading,
} from "@/lib/docs-ui";

function HighlightedText({
  text,
  ranges,
  highlightClassName,
}: {
  text: string;
  ranges: readonly TextRange[];
  highlightClassName: string;
}) {
  if (ranges.length === 0) return <>{text}</>;
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (let i = 0; i < ranges.length; i++) {
    const { start, end } = ranges[i];
    if (start > cursor) {
      parts.push(<Fragment key={`t-${i}`}>{text.slice(cursor, start)}</Fragment>);
    }
    parts.push(
      <mark key={`m-${i}`} className={`bg-transparent ${highlightClassName}`}>
        {text.slice(start, end)}
      </mark>,
    );
    cursor = end;
  }
  if (cursor < text.length) {
    parts.push(<Fragment key="t-end">{text.slice(cursor)}</Fragment>);
  }
  return <>{parts}</>;
}

export function SiteSearch({
  className = "relative ml-auto min-w-0 w-full max-w-[17rem] sm:max-w-[26rem] md:max-w-[31rem] lg:ml-0 lg:max-w-xl",
}: {
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  const listboxId = useId();
  const optionId = (index: number) => `${listboxId}-opt-${index}`;

  const trimmed = query.trim();
  const hasQuery = trimmed.length > 0;

  const searchResults = useMemo<SearchResult<SearchLink>[]>(
    () => (hasQuery ? searchDocs(PREPARED_SEARCH_INDEX, trimmed, 8) : []),
    [hasQuery, trimmed],
  );

  const displayItems = useMemo<SearchResult<SearchLink>[]>(() => {
    if (hasQuery) return searchResults;
    return QUICK_SUGGESTIONS.map((item) => ({
      item,
      score: 0,
      labelMatches: [],
      blurbMatches: [],
    }));
  }, [hasQuery, searchResults]);

  const navigableItems = useMemo<SearchResult<SearchLink>[]>(() => {
    if (hasQuery && searchResults.length === 0) {
      return QUICK_SUGGESTIONS.slice(0, 4).map((item) => ({
        item,
        score: 0,
        labelMatches: [],
        blurbMatches: [],
      }));
    }
    return displayItems;
  }, [hasQuery, searchResults.length, displayItems]);

  // Close dropdown on route navigation.
  useEffect(() => {
    setIsOpen(false);
    setActiveIndex(-1);
  }, [pathname]);

  // Global Cmd/Ctrl+K and `/` shortcuts.
  useEffect(() => {
    function onGlobalKeyDown(e: globalThis.KeyboardEvent) {
      const isModK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
      if (isModK) {
        e.preventDefault();
        if (isOpen && document.activeElement === inputRef.current) {
          setIsOpen(false);
          inputRef.current?.blur();
        } else {
          inputRef.current?.focus();
          setIsOpen(true);
        }
        return;
      }

      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey
      ) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    }

    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [isOpen]);

  // Outside pointer dismissal.
  useEffect(() => {
    if (!isOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  // Keep active keyboard option scrolled into view.
  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, activeIndex]);

  const resolvedActiveIndex =
    navigableItems.length === 0
      ? -1
      : activeIndex >= navigableItems.length
        ? 0
        : activeIndex;

  function navigateTo(href: string) {
    setIsOpen(false);
    setActiveIndex(-1);
    setQuery("");
    inputRef.current?.blur();
    router.push(href);
  }

  function onInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      setActiveIndex((prev) =>
        stepActiveIndex(prev, 1, navigableItems.length),
      );
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      setActiveIndex((prev) =>
        stepActiveIndex(prev, -1, navigableItems.length),
      );
      return;
    }

    if (e.key === "Enter") {
      if (!isOpen) return;
      const targetIndex =
        resolvedActiveIndex >= 0
          ? resolvedActiveIndex
          : hasQuery && navigableItems.length > 0
            ? 0
            : -1;
      if (targetIndex >= 0 && navigableItems[targetIndex]) {
        e.preventDefault();
        navigateTo(navigableItems[targetIndex].item.href);
      }
      return;
    }

    if (e.key === "Escape") {
      if (isOpen) {
        e.preventDefault();
        setIsOpen(false);
        setActiveIndex(-1);
        inputRef.current?.blur();
      }
    }
  }

  const activeDescendant =
    isOpen && resolvedActiveIndex >= 0
      ? optionId(resolvedActiveIndex)
      : undefined;

  return (
    <div
      ref={containerRef}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsOpen(false);
        }
      }}
      className={className}
    >
      <div className="group relative flex items-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500 transition-colors group-focus-within:text-orange-400 light:group-focus-within:text-orange-600"
        >
          <circle
            cx="7"
            cy="7"
            r="4.75"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="m10.5 10.5 3 3"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={inputRef}
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setIsOpen(true);
            setActiveIndex(next.trim() ? 0 : -1);
          }}
          onKeyDown={onInputKeyDown}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendant}
          aria-label="Search documentation"
          placeholder="Search docs, endpoints, errors…"
          className="w-full rounded-md border border-white/[0.12] bg-zinc-900/75 py-1.5 pl-8 pr-14 text-[13px] text-zinc-200 shadow-[inset_0_1px_2px_rgba(0,0,0,0.55),0_1px_0_rgba(255,255,255,0.03)] transition-colors placeholder:text-zinc-500 hover:border-white/[0.2] focus:border-white/30 focus:bg-zinc-900/95 focus:shadow-[inset_0_1px_2px_rgba(0,0,0,0.55),0_0_0_2px_rgba(255,255,255,0.10)] focus:outline-none focus-visible:outline-none max-md:min-h-[40px] light:border-zinc-300 light:bg-[#eae6de] light:text-zinc-900 light:shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)] light:placeholder:text-zinc-500 light:hover:border-zinc-400 light:focus:border-orange-500/60 light:focus:bg-[#f0ece4] light:focus:shadow-[inset_0_1px_2px_rgba(0,0,0,0.06),0_0_0_2px_rgba(194,89,26,0.15)]"
        />
        {hasQuery ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveIndex(-1);
              setIsOpen(true);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2 rounded px-1.5 py-0.5 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-100 active:translate-y-px light:text-zinc-500 light:hover:bg-zinc-100 light:hover:text-zinc-900"
          >
            Clear
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2 hidden items-center gap-1 sm:flex"
          >
            <kbd className="rounded border border-white/[0.12] border-b-white/[0.05] bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] leading-none text-zinc-400 shadow-[0_1px_0_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)] light:border-zinc-300 light:bg-zinc-100 light:text-zinc-600 light:shadow-[0_1px_0_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]">
              ⌘K
            </kbd>
          </span>
        )}
      </div>

      <div className="sr-only" aria-live="polite">
        {isOpen && hasQuery
          ? searchResults.length === 0
            ? `No results for ${trimmed}`
            : `${searchResults.length} ${searchResults.length === 1 ? "result" : "results"}`
          : ""}
      </div>

      {isOpen && (
        <div className="z-30 overflow-hidden rounded-lg border border-white/[0.11] border-t-white/[0.18] bg-[#0a0a0c]/95 opacity-100 shadow-[0_16px_40px_rgba(0,0,0,0.75),0_2px_6px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md max-sm:fixed max-sm:inset-x-4 max-sm:top-16 sm:absolute sm:left-0 sm:right-0 sm:top-full sm:mt-2 sm:w-full light:border-zinc-200 light:bg-[#eae6de]/95 light:shadow-[0_16px_40px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.06)]">
          <ul
            id={listboxId}
            role="listbox"
            aria-label="Search results"
            className="max-h-[min(70vh,26rem)] overflow-y-auto overscroll-contain p-1.5"
          >
            {!hasQuery && (
              <li
                role="presentation"
                className="px-2.5 pb-1 pt-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-500 light:text-zinc-600"
              >
                Quick jump
              </li>
            )}

            {hasQuery && searchResults.length === 0 && (
              <>
                <li
                  role="presentation"
                  className="px-3 py-3 text-sm text-zinc-400 light:text-zinc-600"
                >
                  No matches for{" "}
                  <span className="font-medium text-zinc-200 light:text-zinc-900">
                    “{trimmed}”
                  </span>
                  .
                  <span className="mt-1 block text-xs text-zinc-500 light:text-zinc-600">
                    Try another keyword or jump to a core guide:
                  </span>
                </li>
                {navigableItems.map(({ item }, i) => {
                  const selected = i === resolvedActiveIndex;
                  return (
                    <li key={item.href} role="presentation">
                      <Link
                        ref={(el) => {
                          optionRefs.current[i] = el;
                        }}
                        id={optionId(i)}
                        role="option"
                        aria-selected={selected}
                        href={item.href}
                        onMouseEnter={() => setActiveIndex(i)}
                        onClick={(e) => {
                          e.preventDefault();
                          navigateTo(item.href);
                        }}
                        className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm transition-colors active:translate-y-px ${
                          selected
                            ? "border-white/[0.12] border-t-white/[0.18] bg-white/[0.08] text-zinc-100 shadow-[0_1px_2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)] light:border-zinc-200 light:bg-zinc-100 light:text-zinc-900 light:shadow-none"
                            : "border-transparent text-zinc-300 hover:border-white/[0.06] hover:bg-white/[0.04] light:text-zinc-700 light:hover:border-zinc-200 light:hover:bg-zinc-50"
                        }`}
                      >
                        <span className="truncate font-medium">
                          {item.label}
                        </span>
                        <span className="shrink-0 rounded border border-white/8 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 light:border-zinc-200 light:bg-zinc-100 light:text-zinc-600">
                          {item.section}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </>
            )}

            {(!hasQuery || searchResults.length > 0) &&
              navigableItems.map(({ item, labelMatches, blurbMatches }, i) => {
                const selected = i === resolvedActiveIndex;
                const badgeText = item.parentLabel
                  ? `${item.parentLabel} · ${item.section}`
                  : item.section;
                return (
                  <li key={item.href} role="presentation">
                    <Link
                      ref={(el) => {
                        optionRefs.current[i] = el;
                      }}
                      id={optionId(i)}
                      role="option"
                      aria-selected={selected}
                      href={item.href}
                      onMouseEnter={() => setActiveIndex(i)}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo(item.href);
                      }}
                      className={`block rounded-md border px-3 py-2 text-sm transition-colors active:translate-y-px ${
                        selected
                          ? "border-white/[0.12] border-t-white/[0.18] bg-white/[0.08] text-zinc-100 shadow-[0_1px_2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)] light:border-zinc-200 light:bg-zinc-100 light:text-zinc-900 light:shadow-none"
                          : "border-transparent text-zinc-300 hover:border-white/[0.06] hover:bg-white/[0.04] light:text-zinc-700 light:hover:border-zinc-200 light:hover:bg-zinc-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate font-medium text-zinc-100 light:text-zinc-900">
                          <HighlightedText
                            text={item.label}
                            ranges={labelMatches}
                            highlightClassName="font-semibold text-white underline decoration-white/35 underline-offset-2 light:text-orange-700 light:decoration-orange-500/50"
                          />
                        </span>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                            selected
                              ? "border-white/[0.16] bg-white/[0.09] text-zinc-200 light:border-zinc-300 light:bg-[#eae6de] light:text-zinc-800"
                              : "border-white/8 bg-white/[0.04] text-zinc-400 light:border-zinc-200 light:bg-zinc-100 light:text-zinc-600"
                          }`}
                        >
                          {badgeText}
                        </span>
                      </div>
                      {item.blurb !== undefined && (
                        <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-zinc-400 light:text-zinc-600">
                          <HighlightedText
                            text={item.blurb}
                            ranges={blurbMatches}
                            highlightClassName="font-medium text-zinc-200 underline decoration-white/35 underline-offset-2 light:text-zinc-900 light:decoration-orange-500/50"
                          />
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
          </ul>

          <div className="flex items-center justify-between border-t border-white/8 bg-[#060607]/90 px-3 py-1.5 text-[11px] text-zinc-500 light:border-zinc-200 light:bg-zinc-50 light:text-zinc-600">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5 font-mono text-[10px] leading-none text-zinc-400 light:border-zinc-300 light:bg-[#eae6de] light:text-zinc-600">
                  ↑↓
                </kbd>
                <span>navigate</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5 font-mono text-[10px] leading-none text-zinc-400 light:border-zinc-300 light:bg-[#eae6de] light:text-zinc-600">
                  ↵
                </kbd>
                <span>open</span>
              </span>
              <span className="hidden items-center gap-1 sm:inline-flex">
                <kbd className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5 font-mono text-[10px] leading-none text-zinc-400 light:border-zinc-300 light:bg-[#eae6de] light:text-zinc-600">
                  esc
                </kbd>
                <span>close</span>
              </span>
            </div>
            <span className="font-mono text-[10px] text-zinc-500 light:text-zinc-600">
              {hasQuery
                ? `${searchResults.length} ${searchResults.length === 1 ? "hit" : "hits"}`
                : "Quick jump"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function NavIcon({ id, className = "h-4 w-4 shrink-0" }: { id?: NavIconId; className?: string }) {
  const props = {
    "aria-hidden": true as const,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
  };

  switch (id) {
    case "rocket":
      return (
        <svg {...props}>
          <path d="M9.5 2.5c2.2 0 4 1.8 4 4-1.2 2.4-3.1 4.3-5.5 5.5l-2.5-2.5C6.7 7.1 8.6 5.2 9.5 2.5Z" />
          <path d="M5.5 9.5 3 13l3.5-2.5" />
          <circle cx="9.75" cy="6.25" r="0.75" fill="currentColor" stroke="none" />
        </svg>
      );
    case "lock":
      return (
        <svg {...props}>
          <rect x="3" y="7" width="10" height="6.5" rx="1.5" />
          <path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2" />
        </svg>
      );
    case "globe":
      return (
        <svg {...props}>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M2.75 8h10.5M8 2.5c1.6 1.5 2.25 3.4 2.25 5.5S9.6 12 8 13.5C6.4 12 5.75 10.1 5.75 8S6.4 4 8 2.5Z" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M8 2.25 13 4.2v3.6c0 3.05-2.1 5.3-5 6.05-2.9-.75-5-3-5-6.05V4.2L8 2.25Z" />
        </svg>
      );
    case "database":
      return (
        <svg {...props}>
          <ellipse cx="8" cy="4.25" rx="4.75" ry="1.75" />
          <path d="M3.25 4.25v7.5c0 .97 2.13 1.75 4.75 1.75s4.75-.78 4.75-1.75v-7.5" />
          <path d="M3.25 8c0 .97 2.13 1.75 4.75 1.75s4.75-.78 4.75-1.75" />
        </svg>
      );
    case "book":
      return (
        <svg {...props}>
          <path d="M3 3.25h4a1.5 1.5 0 0 1 1.5 1.5v8.5a1.25 1.25 0 0 0-1.25-1.25H3V3.25ZM13 3.25H9a1.5 1.5 0 0 0-1.5 1.5v8.5a1.25 1.25 0 0 1 1.25-1.25H13V3.25Z" />
        </svg>
      );
    case "flask":
      return (
        <svg {...props}>
          <path d="M6.25 2.5h3.5M6.75 2.5v3.25L3.6 11.8a1.2 1.2 0 0 0 1.06 1.7h6.68a1.2 1.2 0 0 0 1.06-1.7L9.25 5.75V2.5" />
        </svg>
      );
    case "terminal":
      return (
        <svg {...props}>
          <rect x="2.25" y="3" width="11.5" height="10" rx="1.5" />
          <path d="m4.75 6.5 2 1.5-2 1.5M8 9.5h3" />
        </svg>
      );
    case "play":
      return (
        <svg {...props}>
          <path d="M5 3.5 12.25 8 5 12.5V3.5Z" />
        </svg>
      );
    case "zap":
      return (
        <svg {...props}>
          <path d="M8.75 2 3.75 8.75h4.25L7.25 14l5-6.75H8L8.75 2Z" />
        </svg>
      );
    case "sliders":
      return (
        <svg {...props}>
          <path d="M3 4.5h10M3 8h10M3 11.5h10" />
          <circle cx="6" cy="4.5" r="1.25" fill="#09090b" className="light:fill-[#fafafa]" />
          <circle cx="10.5" cy="8" r="1.25" fill="#09090b" className="light:fill-[#fafafa]" />
          <circle cx="5.5" cy="11.5" r="1.25" fill="#09090b" className="light:fill-[#fafafa]" />
        </svg>
      );
    case "git-branch":
      return (
        <svg {...props}>
          <circle cx="5" cy="4" r="1.5" />
          <circle cx="11" cy="5.5" r="1.5" />
          <circle cx="5" cy="12" r="1.5" />
          <path d="M5 5.5v5M11 7c0 2-1.5 3-6 3" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M8 5v3.25l2.25 1.25" />
        </svg>
      );
    case "mail":
      return (
        <svg {...props}>
          <rect x="2.25" y="3.5" width="11.5" height="9" rx="1.5" />
          <path d="m3 4.5 5 4 5-4" />
        </svg>
      );
    case "key":
      return (
        <svg {...props}>
          <circle cx="5.5" cy="8.5" r="2.75" />
          <path d="M7.75 6.75 13 2.5M11 4.25l1.5 1.5" />
        </svg>
      );
    case "layers":
      return (
        <svg {...props}>
          <path d="m8 2.5 5.25 2.75L8 8 2.75 5.25 8 2.5ZM2.75 8 8 10.75 13.25 8M2.75 10.75 8 13.5l5.25-2.75" />
        </svg>
      );
    case "alert":
      return (
        <svg {...props}>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M8 5.25v3.25M8 11h.01" />
        </svg>
      );
    case "code":
      return (
        <svg {...props}>
          <path d="m5.5 5-3 3 3 3M10.5 5l3 3-3 3M9 3.5 7 12.5" />
        </svg>
      );
    case "help":
      return (
        <svg {...props}>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M6.25 6.25a1.75 1.75 0 0 1 3.35.7c0 1.05-1.6 1.3-1.6 2.3M8 11.5h.01" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <circle cx="8" cy="8" r="5.5" />
          <path d="m5.75 8.25 1.5 1.5 3.25-3.5" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="8" cy="8" r="2" />
        </svg>
      );
  }
}

function splitHref(href: string): { path: string; hash: string } {
  const idx = href.indexOf("#");
  if (idx === -1) return { path: href, hash: "" };
  return { path: href.slice(0, idx), hash: href.slice(idx) };
}

function resolveActiveItemKey(
  pathname: string | null,
  currentHash: string,
  clickedKey: string | null,
): string | null {
  if (!pathname) return null;

  const candidates: { key: string; hasHash: boolean }[] = [];
  for (const section of NAV_SECTIONS) {
    for (const link of section.links) {
      const { path, hash } = splitHref(link.href);
      if (path !== pathname) continue;
      if (hash && currentHash === hash) {
        candidates.push({ key: `${section.title}::${link.label}`, hasHash: true });
      } else if (!hash) {
        candidates.push({ key: `${section.title}::${link.label}`, hasHash: false });
      }
    }
  }

  if (candidates.length === 0) return null;
  const hashCandidates = candidates.filter((c) => c.hasHash);
  const pool = hashCandidates.length > 0 ? hashCandidates : candidates;

  if (clickedKey && pool.some((c) => c.key === clickedKey)) {
    return clickedKey;
  }
  return pool[0].key;
}

function findActiveSectionTitle(pathname: string | null, currentHash: string): string | null {
  if (!pathname) return null;
  for (const section of NAV_SECTIONS) {
    for (const link of section.links) {
      const { path, hash } = splitHref(link.href);
      if (path !== pathname) continue;
      if (!hash || currentHash === hash) return section.title;
    }
  }
  return null;
}

export function BrandLogo({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      href="/docs/getting-started"
      onClick={onClick}
      className="group flex shrink-0 items-center gap-2.5 rounded-md py-1 pr-1.5 transition-colors active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 max-md:gap-1.5 max-md:pr-1 light:focus-visible:ring-zinc-900/30"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-orange-400/25 border-t-orange-300/40 bg-gradient-to-b from-orange-500/15 to-orange-500/5 text-orange-300 shadow-[0_1px_2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors group-hover:border-orange-400/40 group-hover:from-orange-500/20 group-hover:to-orange-500/10 light:border-orange-600/25 light:bg-orange-500/10 light:text-orange-700 light:shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-3.5 w-3.5"
        >
          <path d="M8 2.25 13 4.2v3.6c0 3.05-2.1 5.3-5 6.05-2.9-.75-5-3-5-6.05V4.2L8 2.25Z" />
          <path d="M6.25 8.1 7.5 9.35l2.5-2.6" />
        </svg>
      </span>
      <span className="flex items-center gap-2 text-sm font-semibold leading-none tracking-tight text-zinc-100 light:text-zinc-900">
        <span>Metal-Auth</span>
        <span className="shrink-0 rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-400 transition-colors group-hover:border-white/[0.14] group-hover:text-zinc-200 light:border-zinc-300 light:bg-zinc-100 light:text-zinc-600 light:group-hover:border-zinc-400 light:group-hover:text-zinc-900">
          Docs
        </span>
      </span>
    </Link>
  );
}

function SidebarNav({
  onNavigate,
  headerAction,
  searchSlot,
}: {
  onNavigate?: () => void;
  headerAction?: ReactNode;
  searchSlot?: ReactNode;
}) {
  const pathname = usePathname();
  const { sidebarToggles, setSidebarToggle } = useDocsUI();
  const [currentHash, setCurrentHash] = useState("");
  const [clickedKey, setClickedKey] = useState<string | null>(null);
  const [sessionRouteOverrides, setSessionRouteOverrides] = useState<Record<string, boolean>>({});

  // Sync URL hash on mount, hashchange, popstate, and route transitions.
  useEffect(() => {
    setSessionRouteOverrides({});
    setClickedKey(null);
    const syncHash = () => setCurrentHash(window.location.hash || "");
    syncHash();
    window.addEventListener("hashchange", syncHash);
    window.addEventListener("popstate", syncHash);
    return () => {
      window.removeEventListener("hashchange", syncHash);
      window.removeEventListener("popstate", syncHash);
    };
  }, [pathname]);

  const routeActiveSection = useMemo(
    () => findActiveSectionTitle(pathname, currentHash),
    [pathname, currentHash],
  );

  const activeItemKey = useMemo(
    () => resolveActiveItemKey(pathname, currentHash, clickedKey),
    [pathname, currentHash, clickedKey],
  );

  function isSectionOpen(title: string, defaultOpen?: boolean): boolean {
    if (title === routeActiveSection) {
      const override = sessionRouteOverrides[title];
      return override !== undefined ? override : true;
    }
    const persisted = sidebarToggles[title];
    if (persisted !== undefined) {
      return persisted;
    }
    return Boolean(defaultOpen);
  }

  function toggleSection(title: string, currentOpen: boolean) {
    const nextOpen = !currentOpen;
    if (title === routeActiveSection) {
      setSessionRouteOverrides((prev) => ({ ...prev, [title]: nextOpen }));
    }
    setSidebarToggle(title, nextOpen);
  }

  return (
    <div className="flex h-full flex-col bg-[var(--bg-base)] text-zinc-100 light:text-zinc-900">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] bg-gradient-to-b from-white/[0.02] to-transparent px-4 lg:pl-9 light:border-zinc-200 light:bg-none">
        <BrandLogo onClick={onNavigate} />
        {searchSlot}
        {headerAction}
      </div>

      {/* Scrollable Accordion Navigation */}
      <nav aria-label="Documentation sections" className="relative flex-1 overflow-y-auto overscroll-contain px-2.5 py-3 lg:pl-4">
        <div className="space-y-1.5">
          {NAV_SECTIONS.map((section) => {
            const isOpen = isSectionOpen(section.title, section.defaultOpen);
            const isRouteActive = section.title === routeActiveSection;
            return (
              <div
                key={section.title}
                data-sidebar-section={section.title}
                data-route-active={isRouteActive ? "true" : undefined}
              >
                <button
                  type="button"
                  onClick={() => toggleSection(section.title, isOpen)}
                  aria-expanded={isOpen}
                  className={`group relative flex w-full items-center justify-between gap-2 rounded-md border border-white/[0.10] bg-gradient-to-b from-white/[0.10] to-white/[0.06] px-2.5 py-1.5 text-left text-[13px] font-medium tracking-tight shadow-[0_1px_2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.10)] transition-colors active:translate-y-px focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 max-md:min-h-[40px] light:border-zinc-200 light:from-[#eae6de] light:to-[#e5e0d7] light:shadow-[0_1px_2px_rgba(0,0,0,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] ${
                    isRouteActive
                      ? "text-white light:border-zinc-300 light:text-zinc-950"
                      : "text-zinc-200 hover:border-white/[0.14] hover:text-white light:text-zinc-700 light:hover:border-zinc-300 light:hover:text-zinc-950"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <NavIcon
                      id={section.icon}
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isRouteActive
                          ? "text-zinc-100 light:text-zinc-900"
                          : "text-zinc-400 group-hover:text-zinc-200 light:text-zinc-500 light:group-hover:text-zinc-800"
                      }`}
                    />
                    <span className="truncate">{section.title}</span>
                  </span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    className={`sidebar-chevron h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 group-hover:text-zinc-300 light:text-zinc-400 light:group-hover:text-zinc-700 ${
                      isOpen ? "rotate-90" : ""
                    }`}
                  >
                    <path d="m6 4 4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>

                <div className="sidebar-accordion-panel" data-open={isOpen ? "true" : "false"}>
                  <div className="sidebar-accordion-inner">
                    <ul
                      className={`my-1.5 ml-[1.125rem] mr-1.5 space-y-0.5 border-l pl-2.5 transition-colors ${
                        isRouteActive
                          ? "border-white/[0.14] light:border-zinc-300"
                          : "border-white/[0.08] light:border-zinc-200"
                      }`}
                    >
                      {section.links.map((link) => {
                        const itemKey = `${section.title}::${link.label}`;
                        const active = activeItemKey === itemKey;
                        const { hash } = splitHref(link.href);
                        return (
                          <li key={itemKey}>
                            <Link
                              href={link.href}
                              aria-current={active ? "page" : undefined}
                              onClick={() => {
                                setClickedKey(itemKey);
                                if (hash) {
                                  setCurrentHash(hash);
                                } else {
                                  setCurrentHash("");
                                }
                                onNavigate?.();
                              }}
                              className={`group/item relative flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-[13px] transition-colors active:translate-y-px focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 max-md:min-h-[40px] light:focus-visible:ring-zinc-900/30 ${
                                active
                                  ? "border-white/[0.08] bg-gradient-to-b from-white/[0.07] to-white/[0.03] text-white shadow-[0_1px_2px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.06)] hover:bg-white/[0.06] before:absolute before:-left-[11px] before:bottom-1.5 before:top-1.5 before:w-0.5 before:rounded-full before:bg-zinc-100 light:border-zinc-200 light:from-[#eae6de] light:to-[#e5e0d7] light:text-zinc-950 light:shadow-[0_1px_2px_rgba(0,0,0,0.05)] light:before:bg-orange-600"
                                  : "border-transparent text-zinc-400 hover:border-white/[0.07] hover:bg-white/[0.04] hover:text-zinc-100 light:text-zinc-600 light:hover:border-zinc-200 light:hover:bg-zinc-100/80 light:hover:text-zinc-950"
                              }`}
                            >
                              <NavIcon
                                id={link.icon}
                                className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                                  active
                                    ? "text-zinc-100 light:text-orange-600"
                                    : "text-zinc-400 group-hover/item:text-zinc-200 light:text-zinc-500 light:group-hover/item:text-zinc-800"
                                }`}
                              />
                              <span className="truncate">{link.label}</span>
                            </Link>
                          </li>
                        );
                      })}
                      {(section.disabledLinks ?? []).map((link) => (
                        <li key={`${section.title}::${link.label}`}>
                          <span
                            aria-disabled="true"
                            className="flex cursor-not-allowed items-center gap-2 rounded-md border border-transparent px-2.5 py-1.5 text-[13px] text-zinc-600 max-md:min-h-[40px] light:text-zinc-400"
                          >
                            <NavIcon
                              id={link.icon}
                              className="h-3.5 w-3.5 shrink-0 text-zinc-600 light:text-zinc-400"
                            />
                            <span className="truncate">{link.label}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none sticky bottom-0 -mx-2.5 h-6 bg-gradient-to-t from-[var(--bg-base)] to-transparent"
        />
      </nav>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-[100dvh] w-[16rem] shrink-0 overflow-hidden border-r border-white/[0.08] bg-[var(--bg-base)] lg:ml-[max(-6rem,min(0px,calc(48rem_-_50vw)))] lg:block lg:w-[calc(16rem_+_min(6rem,max(0px,50vw_-_48rem)))] light:border-zinc-200">
      <SidebarNav />
    </aside>
  );
}

const HEADER_QUICK_LINKS: {
  href?: string;
  label: string;
  prefix?: string;
  isActive?: (pathname: string) => boolean;
}[] = [
  {
    href: "/docs/getting-started",
    label: "Guides",
    prefix: "/docs/getting-started",
    isActive: (pathname) =>
      pathname.startsWith("/docs/") &&
      !pathname.startsWith("/docs/endpoints-") &&
      !pathname.startsWith("/docs/api-"),
  },
  { href: "/docs/endpoints-core", label: "Endpoints", prefix: "/docs/endpoints-" },
  { href: "/docs/api-core-config", label: "API", prefix: "/docs/api-" },
];

const CRATE_VERSION = "0.3.0";

function ThemeToggle({ className = "h-8 w-8" }: { className?: string }) {
  const { theme, setTheme } = useDocsUI();
  const isLight = theme === "light";
  const label = isLight ? "Switch to dark theme" : "Switch to light theme";

  return (
    <button
      type="button"
      onClick={() => {
        setTheme(theme === "light" ? "dark" : "light");
      }}
      aria-label={label}
      aria-pressed={isLight}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-md border border-white/[0.08] border-t-white/[0.13] bg-white/[0.03] text-zinc-400 shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors hover:border-white/[0.14] hover:bg-white/[0.07] hover:text-zinc-100 active:translate-y-px active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] light:border-zinc-200 light:bg-[#eae6de] light:text-zinc-600 light:shadow-[0_1px_2px_rgba(0,0,0,0.05)] light:hover:border-zinc-300 light:hover:bg-zinc-50 light:hover:text-zinc-900 ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 [[data-theme=light]_&]:hidden"
      >
        <circle cx="8" cy="8" r="2.75" />
        <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.58 3.58l1.06 1.06M11.36 11.36l1.06 1.06M12.42 3.58l-1.06 1.06M4.64 11.36l-1.06 1.06" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="hidden h-4 w-4 [[data-theme=light]_&]:block"
      >
        <path d="M13.25 9.8A5.5 5.5 0 0 1 6.2 2.75a5.5 5.5 0 1 0 7.05 7.05Z" />
      </svg>
    </button>
  );
}

export function HeaderActions() {
  const pathname = usePathname() ?? "";

  return (
    <div className="hidden items-center gap-1 lg:flex">
      <nav
        aria-label="Quick navigation"
        className="flex items-center gap-0.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-0.5 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)] light:border-zinc-200 light:bg-zinc-100/80 light:shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]"
      >
        {HEADER_QUICK_LINKS.map((item) => {
          if (!item.href) {
            return (
              <span
                key={item.label}
                aria-disabled="true"
                className="cursor-not-allowed rounded-md border border-transparent px-2.5 py-1 text-[13px] font-medium text-zinc-600 light:text-zinc-400"
              >
                {item.label}
              </span>
            );
          }
          const active = item.isActive
            ? item.isActive(pathname)
            : pathname === item.prefix ||
              pathname.startsWith(`${item.prefix}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-md border px-2.5 py-1 text-[13px] font-medium transition-colors active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 light:focus-visible:ring-zinc-900/30 ${
                active
                  ? "border-white/[0.1] border-t-white/[0.16] bg-white/[0.08] text-zinc-100 shadow-[0_1px_2px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] light:border-zinc-300/80 light:bg-[#eae6de] light:text-zinc-950 light:shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200 light:text-zinc-600 light:hover:bg-white/60 light:hover:text-zinc-900"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <span
        aria-hidden="true"
        className="mx-2 h-4 w-px bg-white/[0.08] light:bg-zinc-200"
      />

      <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] light:border-zinc-200 light:bg-zinc-100 light:text-zinc-700 light:shadow-none">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-zinc-200/90 light:bg-orange-600" />
        v{CRATE_VERSION}
      </span>

      <ThemeToggle className="ml-1 h-8 w-8" />

      <a
        href="https://github.com/kaiizer777/metal-auth"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Metal-Auth GitHub repository"
        title="GitHub repository"
        className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/[0.08] border-t-white/[0.13] bg-white/[0.03] text-zinc-400 shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors hover:border-white/[0.14] hover:bg-white/[0.07] hover:text-zinc-100 active:translate-y-px active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 light:border-zinc-200 light:bg-[#eae6de] light:text-zinc-600 light:shadow-[0_1px_2px_rgba(0,0,0,0.05)] light:hover:border-zinc-300 light:hover:bg-zinc-50 light:hover:text-zinc-900"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="currentColor"
          className="h-4 w-4"
        >
          <path d="M8 1.25a6.75 6.75 0 0 0-2.13 13.15c.34.06.46-.15.46-.33v-1.17c-1.88.41-2.28-.9-2.28-.9-.3-.78-.75-.99-.75-.99-.61-.42.05-.41.05-.41.68.05 1.04.7 1.04.7.6 1.03 1.58.73 1.97.56.06-.44.23-.73.43-.9-1.5-.17-3.08-.75-3.08-3.34 0-.74.26-1.34.7-1.82-.07-.17-.3-.86.07-1.79 0 0 .57-.18 1.86.7a6.45 6.45 0 0 1 3.39 0c1.29-.88 1.86-.7 1.86-.7.37.93.14 1.62.07 1.79.44.48.7 1.08.7 1.82 0 2.6-1.58 3.17-3.09 3.34.24.21.46.62.46 1.25v1.85c0 .18.12.4.47.33A6.75 6.75 0 0 0 8 1.25Z" />
        </svg>
      </a>
    </div>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      if (e.key !== "Tab") return;
      const root = drawerRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!root.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className="flex shrink-0 items-center lg:hidden">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="mobile-docs-drawer"
        aria-label="Open navigation menu"
        className="inline-flex items-center gap-2 rounded-md border border-white/[0.09] border-t-white/[0.14] bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-200 shadow-[0_1px_2px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors hover:border-white/[0.15] hover:bg-white/[0.07] active:translate-y-px active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 max-md:min-h-[40px] light:border-zinc-200 light:bg-[#eae6de] light:text-zinc-800 light:shadow-[0_1px_2px_rgba(0,0,0,0.05)] light:hover:border-zinc-300 light:hover:bg-zinc-50"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="h-3.5 w-3.5 text-zinc-400 light:text-zinc-600"
        >
          <path d="M2.5 4h11M2.5 8h11M2.5 12h11" strokeLinecap="round" />
        </svg>
        <span className="hidden md:inline">Menu</span>
      </button>

      {open && (
        <div
          ref={drawerRef}
          id="mobile-docs-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Documentation navigation"
          className="fixed inset-0 z-40 flex h-[100dvh] lg:hidden"
        >
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-white/[0.08] bg-[var(--bg-base)] shadow-2xl shadow-black max-md:w-[100vw] max-md:max-w-none light:border-zinc-200 light:shadow-black/20">
            <SidebarNav
              onNavigate={() => setOpen(false)}
              searchSlot={
                <SiteSearch className="relative mx-2 min-w-0 flex-1 md:hidden" />
              }
              headerAction={
                <div className="flex shrink-0 items-center gap-1.5">
                  <ThemeToggle className="h-7 w-7 max-md:h-10 max-md:w-10" />
                  <button
                    ref={closeRef}
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close navigation menu"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-100 max-md:h-10 max-md:w-10 light:border-zinc-200 light:bg-[#eae6de] light:text-zinc-600 light:hover:bg-zinc-100 light:hover:text-zinc-900"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      className="h-3.5 w-3.5"
                    >
                      <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const trail = useMemo(
    () => resolveBreadcrumbs(NAV_SECTIONS, pathname),
    [pathname],
  );
  if (!trail) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-5 text-xs text-zinc-400 light:text-zinc-500">
      <Link href="/docs/getting-started" className="hover:text-orange-300 light:hover:text-orange-700">
        Documentation
      </Link>
      <span aria-hidden="true" className="mx-1.5 text-zinc-700 light:text-zinc-300">
        /
      </span>
      <span>{trail[0]}</span>
      <span aria-hidden="true" className="mx-1.5 text-zinc-700 light:text-zinc-300">
        /
      </span>
      <span aria-current="page" className="text-zinc-300 light:text-zinc-800">
        {trail[1]}
      </span>
    </nav>
  );
}

export function Pager() {
  const pathname = usePathname();
  const pager = useMemo(() => resolvePager(NAV_SECTIONS, pathname), [pathname]);
  if (!pager) return null;
  const { prev, next } = pager;
  return (
    <nav
      aria-label="Page navigation"
      className="mt-12 flex items-center justify-between gap-4 border-t border-zinc-800/80 pt-6 max-md:gap-2 light:border-zinc-200"
    >
      <div className="min-w-0 flex-1" aria-hidden={prev ? undefined : "true"}>
        {prev && (
          <Link
            href={prev.href}
            className="group block rounded-lg border border-zinc-800/90 border-t-white/15 border-b-zinc-700/70 bg-gradient-to-b from-zinc-900/90 to-zinc-900/60 px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors hover:border-white/25 hover:border-t-white/35 active:translate-y-px max-md:px-3 light:border-zinc-200 light:from-[#eae6de] light:to-[#e5e0d7] light:shadow-[0_1px_2px_rgba(0,0,0,0.05)] light:hover:border-zinc-300"
          >
            <span className="block text-[11px] uppercase tracking-wide text-zinc-600 light:text-zinc-500">
              Previous
            </span>
            <span className="block truncate text-sm font-medium text-zinc-200 group-hover:text-white light:text-zinc-800 light:group-hover:text-zinc-950">
              ← {prev.label}
            </span>
          </Link>
        )}
      </div>
      <div
        className="min-w-0 flex-1 text-right"
        aria-hidden={next ? undefined : "true"}
      >
        {next && (
          <Link
            href={next.href}
            className="group block rounded-lg border border-zinc-800/90 border-t-white/15 border-b-zinc-700/70 bg-gradient-to-b from-zinc-900/90 to-zinc-900/60 px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors hover:border-white/25 hover:border-t-white/35 active:translate-y-px max-md:px-3 light:border-zinc-200 light:from-[#eae6de] light:to-[#e5e0d7] light:shadow-[0_1px_2px_rgba(0,0,0,0.05)] light:hover:border-zinc-300"
          >
            <span className="block text-[11px] uppercase tracking-wide text-zinc-600 light:text-zinc-500">
              Next
            </span>
            <span className="block truncate text-sm font-medium text-zinc-200 group-hover:text-white light:text-zinc-800 light:group-hover:text-zinc-950">
              {next.label} →
            </span>
          </Link>
        )}
      </div>
    </nav>
  );
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const SCROLL_LOCK_MS = 800;
const BACK_TO_TOP_SCROLL_Y = 240;
const TOC_SNAPSHOT_PREFIX = "metal-auth-docs:toc:";
// Upper bound on holding a restored snapshot: scroll restoration may never
// happen, and a stale seed must not outlive this window.
const TOC_BOOT_HOLD_MS = 250;
const visitedTocPathnames = new Set<string>();
const SCROLL_KEYS = new Set([
  "ArrowDown",
  "ArrowUp",
  "PageDown",
  "PageUp",
  "Home",
  "End",
  " ",
]);

function tocSignature(items: readonly TocHeading[]): string {
  return items.map((h) => `${h.level}:${h.id}:${h.text}`).join("\n");
}

export function OnThisPage() {
  const pathname = usePathname();
  const initialHeadings = useMemo(
    () => getTocHeadingsForPath(pathname),
    [pathname],
  );
  return (
    <OnThisPageInner
      key={pathname}
      pathname={pathname}
      initialHeadings={initialHeadings}
    />
  );
}

function readHashId(): string {
  if (typeof window === "undefined" || !window.location.hash) return "";
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return window.location.hash.slice(1);
  }
}

function readTocSnapshot(pathname: string): string | null {
  try {
    return window.sessionStorage.getItem(`${TOC_SNAPSHOT_PREFIX}${pathname}`);
  } catch {
    return null;
  }
}

function readNavigationType(): string {
  const [entry] = performance.getEntriesByType("navigation");
  if (entry && "type" in entry && typeof entry.type === "string") {
    return entry.type;
  }
  return "navigate";
}

function OnThisPageInner({
  pathname,
  initialHeadings,
}: {
  pathname: string;
  initialHeadings: TocHeading[];
}) {
  const [headings, setHeadings] = useState<TocHeading[]>(initialHeadings);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [transitionsEnabled, setTransitionsEnabled] = useState(false);
  const [indicator, setIndicator] = useState({
    top: 0,
    height: 0,
    visible: false,
    animate: false,
  });
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const linkRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const clickLockRef = useRef<{ id: string; timer: number } | null>(null);
  const bootSnapshotRef = useRef<TocBootSnapshot | null>(null);

  const clearClickLock = useCallback(() => {
    if (!clickLockRef.current) return;
    window.clearTimeout(clickLockRef.current.timer);
    clickLockRef.current = null;
  }, []);

  const engageClickLock = useCallback(
    (id: string) => {
      clearClickLock();
      setTransitionsEnabled(true);
      const timer = window.setTimeout(() => {
        clickLockRef.current = null;
      }, SCROLL_LOCK_MS);
      clickLockRef.current = { id, timer };
      setActiveId(id);
    },
    [clearClickLock],
  );

  useIsomorphicLayoutEffect(() => {
    const mainEl = document.querySelector("main");
    if (!mainEl) {
      setHeadings([]);
      setActiveId(null);
      setProgress(0);
      setShowBackToTop(false);
      return;
    }

    let observed: { id: string; el: HTMLElement }[] = [];
    let validIds = new Set<string>();
    let lastSignature = tocSignature(initialHeadings);
    let observer: IntersectionObserver | null = null;
    let rafId: number | null = null;
    let bootHoldTimer: number | null = null;

    const releaseBootHold = () => {
      bootSnapshotRef.current = null;
      if (bootHoldTimer === null) return;
      window.clearTimeout(bootHoldTimer);
      bootHoldTimer = null;
    };

    const updateActive = () => {
      const bootSnapshot = bootSnapshotRef.current;
      if (bootSnapshot) {
        if (window.scrollY > 0) {
          releaseBootHold();
        } else {
          // Hold the restored snapshot until the browser restores scroll;
          // recomputing from the top of the page would flash the default state.
          setProgress(bootSnapshot.progress);
          setShowBackToTop(bootSnapshot.backToTop);
          if (!clickLockRef.current) setActiveId(bootSnapshot.id);
          return;
        }
      }

      const docEl = document.documentElement;
      const scrollY = window.scrollY;
      const scrollHeight = docEl.scrollHeight;
      const innerHeight = window.innerHeight;
      setProgress(computeScrollProgress(scrollY, scrollHeight, innerHeight));
      setShowBackToTop(
        scrollHeight > innerHeight + 24 && scrollY >= BACK_TO_TOP_SCROLL_Y,
      );

      if (clickLockRef.current) return;
      if (observed.length === 0) {
        setActiveId(null);
        return;
      }

      const atBottom = isScrolledToBottom(scrollY, scrollHeight, innerHeight);
      const next = selectActiveTocHeading(
        observed.map((t) => ({ id: t.id, top: t.el.getBoundingClientRect().top })),
        0,
        112,
        atBottom,
      );
      setActiveId(next);
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateActive();
      });
    };

    const scanHeadings = (isInitial: boolean) => {
      const nodes = Array.from(
        mainEl.querySelectorAll<HTMLElement>("section[id] > h2, h2[id], h3[id]"),
      );
      const targets: { id: string; el: HTMLElement; text: string; level: number }[] = [];
      for (const el of nodes) {
        const id = el.id || el.closest("section[id]")?.id || "";
        const text = el.textContent ?? "";
        const level = el.tagName === "H3" ? 3 : 2;
        targets.push({ id, el, text, level });
      }

      const normalized = normalizeTocHeadings(targets);
      const signature = tocSignature(normalized);
      if (!isInitial && signature === lastSignature) return;
      if (signature !== lastSignature) {
        lastSignature = signature;
        setHeadings(normalized);
      }

      observer?.disconnect();
      observer = null;
      observed = [];
      validIds = new Set(normalized.map((h) => h.id));

      if (normalized.length === 0) {
        setActiveId(null);
        setProgress(0);
        setShowBackToTop(false);
        return;
      }

      const seenIds = new Set<string>();
      for (const t of targets) {
        if (!validIds.has(t.id) || seenIds.has(t.id)) continue;
        seenIds.add(t.id);
        observed.push({ id: t.id, el: t.el });
      }

      if (typeof IntersectionObserver !== "undefined") {
        observer = new IntersectionObserver(scheduleUpdate, {
          rootMargin: "-96px 0px -60% 0px",
          threshold: [0, 1],
        });
        for (const t of observed) {
          observer.observe(t.el);
        }
      }

      if (isInitial) {
        // Record the pathname even when the hash branch wins: the next SPA
        // navigation must see this document as already visited.
        const restoreDocument = shouldRestoreDocumentSnapshot(
          pathname,
          readNavigationType(),
          visitedTocPathnames,
        );
        const hashId = readHashId();
        if (hashId && validIds.has(hashId)) {
          engageClickLock(hashId);
        } else {
          const snapshot = restoreDocument
            ? resolveTocBootSnapshot(readTocSnapshot(pathname), validIds)
            : null;
          if (snapshot) {
            bootSnapshotRef.current = snapshot;
            setActiveId(snapshot.id);
            setProgress(snapshot.progress);
            setShowBackToTop(snapshot.backToTop);
            bootHoldTimer = window.setTimeout(() => {
              bootHoldTimer = null;
              releaseBootHold();
              scheduleUpdate();
            }, TOC_BOOT_HOLD_MS);
          }
        }
      }
      updateActive();
    };

    scanHeadings(true);

    const handleHashChange = () => {
      const hashId = readHashId();
      if (hashId && validIds.has(hashId)) {
        engageClickLock(hashId);
      }
    };

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) clearClickLock();
    };

    let mutationRafId: number | null = null;
    const mutationObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            if (mutationRafId !== null) return;
            mutationRafId = window.requestAnimationFrame(() => {
              mutationRafId = null;
              scanHeadings(false);
            });
          })
        : null;
    mutationObserver?.observe(mainEl, { childList: true, subtree: true });

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    window.addEventListener("load", updateActive, { once: true });
    window.addEventListener("pageshow", updateActive);
    window.addEventListener("hashchange", handleHashChange);
    window.addEventListener("scrollend", clearClickLock, { passive: true });
    window.addEventListener("wheel", clearClickLock, { passive: true });
    window.addEventListener("touchmove", clearClickLock, { passive: true });
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (mutationRafId !== null) window.cancelAnimationFrame(mutationRafId);
      releaseBootHold();
      clearClickLock();
      observer?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("load", updateActive);
      window.removeEventListener("pageshow", updateActive);
      window.removeEventListener("hashchange", handleHashChange);
      window.removeEventListener("scrollend", clearClickLock);
      window.removeEventListener("wheel", clearClickLock);
      window.removeEventListener("touchmove", clearClickLock);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [clearClickLock, engageClickLock, initialHeadings, pathname]);

  useIsomorphicLayoutEffect(() => {
    const syncIndicator = () => {
      if (!activeId) {
        setIndicator((prev) =>
          prev.visible ? { ...prev, visible: false, animate: false } : prev,
        );
        return;
      }
      const activeEl = linkRefs.current.get(activeId);
      if (!activeEl) {
        setIndicator((prev) =>
          prev.visible ? { ...prev, visible: false, animate: false } : prev,
        );
        return;
      }
      setIndicator((prev) => {
        const nextTop = activeEl.offsetTop;
        const nextHeight = activeEl.offsetHeight;
        if (prev.visible && prev.top === nextTop && prev.height === nextHeight) {
          return prev;
        }
        return {
          top: nextTop,
          height: nextHeight,
          visible: true,
          animate: prev.visible,
        };
      });
    };

    syncIndicator();

    const activeEl = activeId ? linkRefs.current.get(activeId) : undefined;
    const container = scrollContainerRef.current;
    if (container && activeEl) {
      const elTop = activeEl.offsetTop;
      const elBottom = elTop + activeEl.offsetHeight;
      const viewTop = container.scrollTop;
      const viewBottom = viewTop + container.clientHeight;
      if (elTop < viewTop) {
        container.scrollTop = elTop;
      } else if (elBottom > viewBottom) {
        container.scrollTop = elBottom - container.clientHeight;
      }
    }

    if (typeof ResizeObserver === "undefined" || !listRef.current) return;
    const ro = new ResizeObserver(syncIndicator);
    ro.observe(listRef.current);
    return () => ro.disconnect();
  }, [activeId, headings]);

  useEffect(() => {
    // Only genuine input (or an explicit hash jump via engageClickLock) animates
    // the TOC: post-load scroll restoration must settle instantly, otherwise a
    // refresh visibly transitions from defaults.
    const enableTransitions = () => setTransitionsEnabled(true);

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) enableTransitions();
    };

    window.addEventListener("wheel", enableTransitions, { passive: true });
    window.addEventListener("touchmove", enableTransitions, { passive: true });
    window.addEventListener("pointerdown", enableTransitions, { passive: true });
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("wheel", enableTransitions);
      window.removeEventListener("touchmove", enableTransitions);
      window.removeEventListener("pointerdown", enableTransitions);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!activeId) return;
    try {
      window.sessionStorage.setItem(
        `${TOC_SNAPSHOT_PREFIX}${pathname}`,
        JSON.stringify({
          id: activeId,
          progress,
          backToTop: showBackToTop,
          top: indicator.visible ? indicator.top : undefined,
          height: indicator.visible ? indicator.height : undefined,
        }),
      );
    } catch {
      // Ignore storage errors in restricted/private contexts.
    }
  }, [
    activeId,
    progress,
    showBackToTop,
    indicator.visible,
    indicator.top,
    indicator.height,
    pathname,
  ]);

  const scrollToTop = useCallback(() => {
    clearClickLock();
    setTransitionsEnabled(true);
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, [clearClickLock]);

  if (headings.length === 0) return null;

  return (
    <aside
      aria-label="On this page"
      className="docs-toc hidden w-64 shrink-0 xl:block 2xl:w-72"
    >
      <div className="sticky top-14 flex h-[calc(100dvh-3.5rem)] flex-col py-10 pr-4">
        <div className="mb-4 shrink-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500 light:text-zinc-600">
            On this page
          </p>
          <div
            aria-hidden="true"
            className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06] light:bg-zinc-200"
          >
            <div
              data-toc-progress=""
              className={`h-full rounded-full bg-gradient-to-r from-orange-500/80 via-orange-400 to-orange-300/90 shadow-[0_0_8px_rgba(224,123,57,0.4)] ${
                transitionsEnabled ? "transition-[width] duration-150 ease-out" : ""
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div
          ref={scrollContainerRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1"
        >
          <div className="relative">
            <div
              aria-hidden="true"
              data-toc-indicator=""
              className={`pointer-events-none absolute left-0 top-0 w-[2.5px] rounded-full bg-gradient-to-b from-orange-300 via-orange-400 to-orange-500 shadow-[0_0_12px_rgba(224,123,57,0.55),0_0_4px_rgba(224,123,57,0.8)] will-change-[transform,height,opacity] ${
                indicator.animate && transitionsEnabled
                  ? "transition-[transform,height,opacity] duration-350 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  : ""
              }`}
              style={{
                transform: `translateY(${indicator.top}px)`,
                height: `${indicator.height}px`,
                opacity: indicator.visible ? 1 : 0,
              }}
            />
            <ul
              ref={listRef}
              className="space-y-1 border-l border-white/[0.08] light:border-zinc-200"
            >
              {headings.map((heading) => {
                const isActive = activeId === heading.id;
                const isSub = heading.level === 3;
                return (
                  <li key={heading.id}>
                    <a
                      ref={(el) => {
                        if (el) {
                          linkRefs.current.set(heading.id, el);
                        } else {
                          linkRefs.current.delete(heading.id);
                        }
                      }}
                      href={`#${heading.id}`}
                      data-toc-id={heading.id}
                      aria-current={isActive ? "location" : undefined}
                      onClick={() => engageClickLock(heading.id)}
                      className={`docs-toc-link block rounded-r-md pr-2.5 leading-snug focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-400/50 ${
                        transitionsEnabled
                          ? "transition-[color,background-color,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)]"
                          : ""
                      } ${
                        isSub ? "py-1.5 pl-6 text-[12px]" : "py-1.5 pl-3.5 text-[13px]"
                      } ${
                        isActive
                          ? "docs-toc-link-active translate-x-0.5 bg-gradient-to-r from-orange-500/[0.10] via-orange-500/[0.04] to-transparent font-medium text-orange-300 shadow-[inset_0_1px_0_rgba(224,123,57,0.12)] light:from-orange-500/[0.12] light:text-orange-700 light:shadow-none"
                          : isSub
                            ? "text-zinc-500 hover:bg-white/[0.025] hover:text-zinc-300 light:text-zinc-500 light:hover:bg-zinc-100 light:hover:text-zinc-800"
                            : "font-medium text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-100 light:text-zinc-600 light:hover:bg-zinc-100 light:hover:text-zinc-900"
                      }`}
                    >
                      <span className="line-clamp-2">{heading.text}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div
          data-toc-back-to-top=""
          aria-hidden={!showBackToTop}
          className={`mt-auto shrink-0 border-t border-white/[0.06] pt-3 light:border-zinc-200 ${
            transitionsEnabled
              ? "transition-[opacity,transform] duration-350 ease-[cubic-bezier(0.16,1,0.3,1)]"
              : ""
          } ${
            showBackToTop
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none translate-y-2 opacity-0"
          }`}
        >
          <button
            type="button"
            disabled={!showBackToTop}
            tabIndex={showBackToTop ? 0 : -1}
            onClick={scrollToTop}
            className="group inline-flex items-center gap-1.5 rounded-sm py-1 text-[11.5px] font-medium text-zinc-400 transition-colors duration-150 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#060607] light:text-zinc-600 light:hover:text-zinc-950 light:focus-visible:ring-offset-[#fafafa]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:-translate-y-0.5"
            >
              <path d="M8 12.5V3.5M4.5 7 8 3.5 11.5 7" />
            </svg>
            <span>Back to top</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

export const TableOfContents = OnThisPage;
