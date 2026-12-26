"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { usePathname } from "next/navigation";
import { useDocsUI } from "@/docs-ui-context";
import { attemptCopy, clampTabIndex, slugifySectionTitle } from "@/lib/docs-ui";
import {
  activeSnippetTabs,
  parseHighlightLines,
  resolveSnippetLang,
  resolveSnippetText,
  resolveSyncedTabIndex,
  snippetCopyLabel,
  snippetSyncStorageKey,
  splitTokensByLine,
  tokenizeSnippet,
} from "@/lib/snippet-ui";

function useCopyFeedback() {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const seqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  async function triggerCopy(text: string) {
    const seq = ++seqRef.current;
    const outcome = await attemptCopy(() => navigator.clipboard.writeText(text));
    if (!mountedRef.current || seq !== seqRef.current) return;

    setCopyState(outcome);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (!mountedRef.current) return;
      setCopyState("idle");
    }, 1600);
  }

  return { copyState, triggerCopy };
}

export function PageHeader({
  kicker,
  title,
  lede,
}: {
  kicker: string;
  title: string;
  lede: string;
}) {
  const pathname = usePathname();
  const { copyState, triggerCopy } = useCopyFeedback();

  function handleCopyPageLink() {
    const resolvedPath = pathname || window.location.pathname;
    const url = new URL(resolvedPath, window.location.origin);
    void triggerCopy(url.toString());
  }

  const label =
    copyState === "copied"
      ? "Copied"
      : copyState === "manual"
        ? "Select + copy manually"
        : "Copy link";

  const buttonTone =
    copyState === "copied"
      ? "border-orange-500/30 bg-orange-500/15 text-orange-300 light:border-orange-600/30 light:bg-orange-500/10 light:text-orange-700"
      : "border-zinc-800/80 bg-zinc-900/60 text-zinc-400 hover:bg-zinc-800/80 hover:text-orange-300 light:border-zinc-300 light:bg-[#eae6de] light:text-zinc-600 light:hover:bg-zinc-50 light:hover:text-orange-700";

  return (
    <div className="mb-10 border-b border-zinc-800/70 pb-8 light:border-[#d5cfc4]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-400 light:text-orange-700">
          {kicker}
        </p>
        <button
          type="button"
          onClick={handleCopyPageLink}
          aria-label="Copy page link"
          aria-live="polite"
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70 ${buttonTone}`}
        >
          {copyState === "copied" ? (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m5 12 5 5L20 7" />
            </svg>
          ) : (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          )}
          <span>{label}</span>
        </button>
      </div>
      <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.025em] text-zinc-50 sm:text-[36px] light:text-zinc-950">
        {title}
      </h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-zinc-400 light:text-zinc-600">
        {lede}
      </p>
    </div>
  );
}

export function Section({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children: React.ReactNode;
}) {
  const sectionId = id ?? slugifySectionTitle(title);
  const { copyState, triggerCopy } = useCopyFeedback();

  function handleAnchorClick(
    event: React.MouseEvent<HTMLAnchorElement>,
  ) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    const url = new URL(
      window.location.pathname,
      window.location.origin,
    );
    url.hash = encodeURIComponent(sectionId);
    void triggerCopy(url.toString());
  }

  const anchorVisibility =
    copyState !== "idle"
      ? "opacity-100"
      : "opacity-0 group-hover:opacity-100 focus:opacity-100 focus-visible:opacity-100";

  const anchorTone =
    copyState === "copied"
      ? "text-orange-400 light:text-orange-600"
      : "text-zinc-500 hover:text-orange-300 light:text-zinc-400 light:hover:text-orange-700";

  const statusText =
    copyState === "copied"
      ? "Section link copied"
      : copyState === "manual"
        ? "Select and copy section link manually"
        : "";

  return (
    <section
      id={sectionId}
      className="mb-10 scroll-mt-20 [section+&]:border-t [section+&]:border-zinc-800/50 [section+&]:pt-8 light:[section+&]:border-zinc-200"
    >
      <h2 className="group mb-4 flex items-center gap-2 text-[19px] font-semibold tracking-tight text-zinc-50 light:text-zinc-950">
        {title}
        <a
          href={`#${sectionId}`}
          onClick={handleAnchorClick}
          aria-label={`Copy link to ${title}`}
          className={`inline-flex shrink-0 items-center rounded p-0.5 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70 ${anchorVisibility} ${anchorTone}`}
        >
          {copyState === "copied" ? (
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m5 12 5 5L20 7" />
            </svg>
          ) : (
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          )}
        </a>
      </h2>
      <span className="sr-only" aria-live="polite">
        {statusText}
      </span>
      <div className="space-y-4 text-[15px] leading-relaxed text-zinc-400 light:text-zinc-700">
        {children}
      </div>
    </section>
  );
}

export interface CodeTab {
  label: string;
  code: string;
  lang?: string;
  filename?: string;
  highlightLines?: string | readonly number[];
}

function CodeLines({
  text,
  lang,
  highlightLines,
}: {
  text: string;
  lang: string;
  highlightLines?: string | readonly number[];
}) {
  const highlighted = parseHighlightLines(highlightLines);
  const tokens = tokenizeSnippet(text, lang);
  const rawLines = splitTokensByLine(tokens);
  const lines =
    rawLines.length > 1 && rawLines[rawLines.length - 1].length === 0
      ? rawLines.slice(0, -1)
      : rawLines;

  return (
    <code className="block min-w-max">
      {lines.map((lineTokens, lineIdx) => {
        const lineNumber = lineIdx + 1;
        const isHighlighted = highlighted.has(lineNumber);
        return (
          <span
            key={lineIdx}
            data-highlighted={isHighlighted ? "true" : undefined}
            className={
              isHighlighted
                ? "docs-code-line docs-code-line-highlighted"
                : "docs-code-line"
            }
          >
            {lineTokens.map((tok, tokIdx) =>
              tok.kind === "plain" ? (
                tok.value
              ) : (
                <span key={tokIdx} className={`tok-${tok.kind}`}>
                  {tok.value}
                </span>
              ),
            )}
          </span>
        );
      })}
    </code>
  );
}

function hashKey(sig: string): string {
  let hash = 2166136261;
  for (let i = 0; i < sig.length; i++) {
    hash ^= sig.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function deriveAutoSyncKey(pathname: string, tabs: readonly CodeTab[]): string {
  const sig = `${pathname}|${tabs.map((t) => `${t.label}:${t.code}`).join("|")}`;
  return `auto-${hashKey(sig)}`;
}

export function Code({
  code,
  lang,
  tabs,
  filename,
  highlightLines,
  syncKey,
}: {
  code?: string;
  lang?: string;
  tabs?: CodeTab[];
  filename?: string;
  highlightLines?: string | readonly number[];
  syncKey?: string;
}) {
  const pathname = usePathname();
  const list = activeSnippetTabs(tabs);
  const { getCodeTabLabel, setCodeTabLabel } = useDocsUI();
  const [localActive, setLocalActive] = useState(0);
  const { copyState, triggerCopy } = useCopyFeedback();
  const preRef = useRef<HTMLPreElement | null>(null);
  const tablistId = useId();
  const tabId = (i: number) => `${tablistId}-tab-${i}`;
  const panelId = (i: number) => `${tablistId}-panel-${i}`;
  const explicitKey = snippetSyncStorageKey(syncKey) ? syncKey?.trim() : undefined;
  const effectiveSyncKey =
    list !== undefined
      ? (explicitKey ?? deriveAutoSyncKey(pathname, list))
      : undefined;
  const storageKey = snippetSyncStorageKey(effectiveSyncKey);

  useEffect(() => {
    setLocalActive(0);
  }, [effectiveSyncKey]);

  const storedLabel = storageKey ? getCodeTabLabel(effectiveSyncKey) : undefined;
  const rawActive =
    storageKey && list !== undefined && storedLabel !== undefined
      ? resolveSyncedTabIndex(list, storedLabel, localActive)
      : localActive;
  const clamped = clampTabIndex(rawActive, list?.length ?? 0);

  function selectTab(nextIndex: number) {
    setLocalActive(nextIndex);
    if (!storageKey || list === undefined) return;
    const chosen = list[nextIndex];
    if (!chosen) return;
    setCodeTabLabel(effectiveSyncKey, chosen.label);
  }

  function onTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (list === undefined) return;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (clamped + 1) % list.length;
    else if (e.key === "ArrowLeft")
      next = (clamped - 1 + list.length) % list.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = list.length - 1;
    if (next === null) return;
    e.preventDefault();
    selectTab(next);
    document.getElementById(tabId(next))?.focus();
  }

  const shownTab = list?.[clamped];
  const text = resolveSnippetText(shownTab?.code, code);
  const shownLang = resolveSnippetLang(shownTab?.lang, lang);
  const rawFilename = shownTab?.filename ?? filename;
  const shownFilename =
    rawFilename !== undefined && rawFilename.trim() !== ""
      ? rawFilename
      : undefined;

  const scrollStorageKey = `metal-auth-docs:snippet-scroll:${pathname}:${effectiveSyncKey ?? shownFilename ?? shownLang}:${clamped}`;

  useLayoutEffect(() => {
    const el = preRef.current;
    if (!el || typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem(scrollStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { top?: number; left?: number };
      if (typeof parsed.top === "number") el.scrollTop = parsed.top;
      if (typeof parsed.left === "number") el.scrollLeft = parsed.left;
    } catch {
      // Ignore storage errors
    }
  }, [scrollStorageKey]);

  function handlePreScroll(e: React.UIEvent<HTMLPreElement>) {
    if (typeof window === "undefined") return;
    const el = e.currentTarget;
    try {
      window.sessionStorage.setItem(
        scrollStorageKey,
        JSON.stringify({ top: el.scrollTop, left: el.scrollLeft }),
      );
    } catch {
      // Ignore storage errors
    }
  }

  function copy() {
    // Clipboard API missing or denied: ask the user to copy manually.
    void triggerCopy(text);
  }

  const copyAriaLabel =
    copyState === "copied"
      ? `Copied ${shownLang} code to clipboard`
      : copyState === "manual"
        ? `Copy failed: select and copy ${shownLang} code manually`
        : `Copy ${shownLang} code to clipboard`;

  return (
    <div
      data-snippet
      data-lang={shownLang}
      data-code-sync={effectiveSyncKey}
      className="docs-snippet overflow-hidden rounded-lg border border-zinc-800/90 border-t-white/15 border-b-zinc-700/70 bg-gradient-to-b from-zinc-900 to-zinc-900/90 shadow-[0_1px_2px_rgba(0,0,0,0.5),0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] light:border-[#d5cfc4] light:from-[#e8e4dc] light:to-[#e4dfd6] light:shadow-[0_1px_2px_rgba(0,0,0,0.06),0_4px_12px_rgba(0,0,0,0.04)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-black/40 bg-zinc-900/75 px-4 py-1.5 shadow-[inset_0_-1px_0_rgba(255,255,255,0.03)] light:border-[#d5cfc4] light:bg-[#dfd9ce] light:shadow-none">
        {list !== undefined ? (
          <div
            role="tablist"
            aria-label="Code variants"
            onKeyDown={onTabKeyDown}
            className="flex min-w-0 items-center gap-1 overflow-x-auto"
          >
            {list.map((tab, i) => (
              <button
                key={`${tab.label}-${i}`}
                id={tabId(i)}
                type="button"
                role="tab"
                data-tab-label={tab.label}
                aria-selected={i === clamped}
                aria-controls={panelId(i)}
                tabIndex={i === clamped ? 0 : -1}
                onClick={() => selectTab(i)}
                className={`shrink-0 rounded-md px-2 py-1 font-mono text-[11px] transition-colors active:translate-y-px max-md:min-h-[40px] max-md:px-3 ${
                  i === clamped
                    ? "border border-zinc-700/80 border-t-white/15 bg-gradient-to-b from-zinc-700/80 to-zinc-800 text-orange-300 shadow-[0_1px_2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)] light:border-zinc-300 light:from-[#eae6de] light:to-[#e5e0d7] light:text-orange-700 light:shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "border border-transparent text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-300 light:text-zinc-600 light:hover:bg-zinc-200/70 light:hover:text-zinc-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            {shownFilename ? (
              <span className="docs-snippet-filename truncate font-mono text-[11px] text-zinc-300 light:text-zinc-700">
                {shownFilename}
              </span>
            ) : (
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 light:text-zinc-600">
                {shownLang}
              </span>
            )}
          </div>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {list !== undefined
            ? list.map((tab, i) => {
                const tabLang = resolveSnippetLang(tab.lang, lang);
                const rawTabFilename = tab.filename ?? filename;
                const tabFilename =
                  rawTabFilename !== undefined && rawTabFilename.trim() !== ""
                    ? rawTabFilename
                    : undefined;
                const isActive = i === clamped;
                return (
                  <span
                    key={`${tab.label}-${i}-meta`}
                    data-tab-meta=""
                    data-tab-label={tab.label}
                    hidden={!isActive}
                    className={
                      isActive
                        ? "inline-flex items-center gap-2"
                        : "hidden items-center gap-2"
                    }
                  >
                    {tabFilename && (
                      <span className="docs-snippet-filename hidden truncate font-mono text-[11px] text-zinc-400 sm:inline light:text-zinc-600">
                        {tabFilename}
                      </span>
                    )}
                    <span className="shrink-0 font-mono text-[11px] uppercase tracking-wider text-zinc-500 light:text-zinc-600">
                      {tabLang}
                    </span>
                  </span>
                );
              })
            : shownFilename && (
                <span className="shrink-0 font-mono text-[11px] uppercase tracking-wider text-zinc-500 light:text-zinc-600">
                  {shownLang}
                </span>
              )}
          <button
            type="button"
            onClick={copy}
            aria-label={copyAriaLabel}
            className={`shrink-0 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors active:translate-y-px active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)] max-md:min-h-[40px] ${
              copyState === "copied"
                ? "border-orange-500/30 border-t-orange-400/40 bg-orange-500/15 text-orange-300 shadow-[0_1px_2px_rgba(0,0,0,0.35)] light:border-orange-600/30 light:bg-orange-500/10 light:text-orange-700 light:shadow-none"
                : "border-zinc-800/80 border-t-zinc-700/60 bg-zinc-900/80 text-zinc-400 shadow-[0_1px_2px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-zinc-800 hover:text-orange-300 light:border-zinc-300 light:bg-[#eae6de] light:text-zinc-600 light:shadow-[0_1px_2px_rgba(0,0,0,0.04)] light:hover:bg-zinc-50 light:hover:text-orange-700"
            }`}
          >
            {snippetCopyLabel(copyState)}
          </button>
        </div>
      </div>
      {list !== undefined ? (
        list.map((tab, i) => {
          const isActive = i === clamped;
          return (
            <pre
              key={`${tab.label}-${i}-panel`}
              ref={isActive ? preRef : undefined}
              onScroll={isActive ? handlePreScroll : undefined}
              role="tabpanel"
              id={panelId(i)}
              aria-labelledby={tabId(i)}
              data-tab-panel=""
              data-tab-label={tab.label}
              hidden={!isActive}
              tabIndex={isActive ? 0 : -1}
              className="max-h-[70vh] overflow-auto bg-zinc-950/60 py-3.5 text-[12px] leading-[1.55] text-zinc-200 shadow-[inset_0_2px_4px_rgba(0,0,0,0.35)] light:bg-[#e8e4dc] light:text-zinc-800 light:shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]"
            >
              <CodeLines
                text={resolveSnippetText(tab.code, code)}
                lang={resolveSnippetLang(tab.lang, lang)}
                highlightLines={tab.highlightLines ?? highlightLines}
              />
            </pre>
          );
        })
      ) : (
        <pre
          ref={preRef}
          onScroll={handlePreScroll}
          className="max-h-[70vh] overflow-auto bg-zinc-950/60 py-3.5 text-[12px] leading-[1.55] text-zinc-200 shadow-[inset_0_2px_4px_rgba(0,0,0,0.35)] light:bg-[#e8e4dc] light:text-zinc-800 light:shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]"
        >
          <CodeLines
            text={text}
            lang={shownLang}
            highlightLines={highlightLines}
          />
        </pre>
      )}
    </div>
  );
}

export function KeyTable({ rows }: { rows: [string, string][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-white/[0.10] border-t-white/[0.16] bg-[#0c0c0e] pt-1 shadow-[0_2px_8px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.05)] light:border-[#d5cfc4] light:bg-[#eae6de] light:shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <table className="w-full text-left text-sm">
        <tbody>
          {rows.map(([key, value]) => (
            <tr
              key={key}
              className="border-b border-white/[0.06] transition-colors hover:bg-white/[0.025] last:border-0 light:border-[#d5cfc4] light:hover:bg-zinc-50"
            >
              <td className="w-56 shrink-0 border-r border-white/[0.05] px-4 py-3 align-top font-mono text-[12px] font-medium text-orange-300/95 max-md:w-32 max-md:px-3 light:border-[#d5cfc4] light:text-orange-700">
                {key}
              </td>
              <td className="px-4 py-3 text-[13px] leading-relaxed text-zinc-200 max-md:px-3 light:text-zinc-700">
                {value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EndpointTable({
  rows,
}: {
  rows: [method: string, path: string, notes: string][];
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-800/90 border-t-white/15 border-b-zinc-700/70 bg-gradient-to-b from-zinc-900/90 to-zinc-900/60 shadow-[0_1px_2px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.05)] light:border-[#d5cfc4] light:from-[#eae6de] light:to-[#e5e0d7]/80 light:shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <table className="w-full text-left text-sm">
        <tbody>
          {rows.map(([method, path, notes]) => (
            <tr
              key={`${method} ${path}`}
              className="border-b border-zinc-800/70 last:border-0 light:border-[#d5cfc4]"
            >
              <td className="whitespace-nowrap px-4 py-2.5 align-top font-mono">
                <span className="inline-flex rounded border border-orange-500/25 border-t-orange-400/30 bg-orange-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-orange-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] light:border-orange-600/25 light:bg-orange-500/10 light:text-orange-700 light:shadow-none">
                  {method}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 align-top font-mono text-[12px] text-zinc-200 light:text-zinc-900">
                {path}
              </td>
              <td className="px-4 py-2.5 text-[13px] text-zinc-400 light:text-zinc-600">{notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type CalloutVariant = "warning" | "security" | "info" | "note" | "tip";

const CALLOUT_STYLES: Record<CalloutVariant, string> = {
  warning: "border-amber-400/30 bg-amber-400/5 text-amber-200/90 light:border-amber-500/35 light:bg-amber-50 light:text-amber-950",
  security: "border-red-400/30 bg-red-400/5 text-red-200/90 light:border-red-500/35 light:bg-red-50 light:text-red-950",
  info: "border-orange-400/30 bg-orange-400/5 text-zinc-300 light:border-orange-500/35 light:bg-orange-50 light:text-zinc-800",
  note: "border-sky-400/30 bg-sky-400/5 text-sky-100/90 light:border-sky-500/35 light:bg-sky-50 light:text-sky-950",
  tip: "border-teal-400/30 bg-teal-400/5 text-teal-100/90 light:border-teal-500/35 light:bg-teal-50 light:text-teal-950",
};

const CALLOUT_ACCENTS: Record<CalloutVariant, string> = {
  warning: "text-amber-300 light:text-amber-700",
  security: "text-red-300 light:text-red-700",
  info: "text-orange-300 light:text-orange-700",
  note: "text-sky-300 light:text-sky-700",
  tip: "text-orange-300 light:text-teal-700",
};

function CalloutIcon({ variant }: { variant: CalloutVariant }) {
  const props = {
    width: 15,
    height: 15,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    className: `mt-0.5 shrink-0 ${CALLOUT_ACCENTS[variant]}`,
  };

  if (variant === "warning") {
    return (
      <svg {...props}>
        <path d="M12 3 2.5 20h19L12 3Z" />
        <path d="M12 10v4" />
        <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (variant === "security") {
    return (
      <svg {...props}>
        <path d="M12 3 4.5 6v5.5c0 4.8 3.2 8.7 7.5 9.8 4.3-1.1 7.5-5 7.5-9.8V6L12 3Z" />
        <path d="M12 9v4" />
        <circle cx="12" cy="16" r="0.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (variant === "tip") {
    return (
      <svg {...props}>
        <path d="M9 18h6" />
        <path d="M10 21h4" />
        <path d="M12 3a6 6 0 0 0-3.5 10.9c.7.5 1.1 1.2 1.2 2.1h4.6c.1-.9.5-1.6 1.2-2.1A6 6 0 0 0 12 3Z" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <circle cx="12" cy="8" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Callout({
  variant = "info",
  title,
  children,
}: {
  variant?: CalloutVariant;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="note"
      aria-label={title}
      data-variant={variant}
      className={`rounded-lg border px-4 py-3.5 text-sm leading-relaxed shadow-[0_1px_2px_rgba(0,0,0,0.35),0_4px_10px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.06)] light:shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${CALLOUT_STYLES[variant]}`}
    >
      <div className="mb-1 flex items-center gap-2">
        <CalloutIcon variant={variant} />
        <p className="text-[13px] font-semibold">{title}</p>
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function statusTierClasses(status: number | string): string {
  const code = typeof status === "number" ? status : Number.parseInt(status, 10);
  if (Number.isFinite(code)) {
    if (code >= 200 && code < 300) {
      return "border-orange-400/30 bg-orange-400/10 text-orange-300 light:border-orange-600/25 light:bg-orange-500/10 light:text-orange-700";
    }
    if (code >= 300 && code < 400) {
      return "border-sky-400/30 bg-sky-400/10 text-sky-300 light:border-sky-600/25 light:bg-sky-500/10 light:text-sky-700";
    }
    if (code >= 400 && code < 500) {
      return "border-amber-400/30 bg-amber-400/10 text-amber-300 light:border-amber-600/25 light:bg-amber-500/10 light:text-amber-800";
    }
    if (code >= 500 && code < 600) {
      return "border-red-400/30 bg-red-400/10 text-red-300 light:border-red-600/25 light:bg-red-500/10 light:text-red-700";
    }
  }
  return "border-zinc-700 bg-zinc-800/80 text-zinc-300 light:border-zinc-300 light:bg-zinc-100 light:text-zinc-700";
}

export function StatusBadge({
  status,
  label,
  className = "",
}: {
  status: number | string;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_2px_rgba(0,0,0,0.25)] ${statusTierClasses(status)} ${className}`}
    >
      <span>{status}</span>
      {label ? <span className="opacity-85">{label}</span> : null}
    </span>
  );
}

function formatJsonPayload(data: unknown): string {
  if (typeof data === "string") {
    try {
      return JSON.stringify(JSON.parse(data), null, 2);
    } catch {
      return data;
    }
  }
  try {
    return JSON.stringify(data, null, 2) ?? String(data);
  } catch {
    return String(data);
  }
}

export function JsonDrawer({
  title,
  data,
  status,
  statusLabel,
  defaultOpen = false,
}: {
  title: string;
  data: unknown;
  status?: number | string;
  statusLabel?: string;
  defaultOpen?: boolean;
}) {
  const pathname = usePathname();
  const { jsonDrawers, setJsonDrawer } = useDocsUI();
  const { copyState, triggerCopy } = useCopyFeedback();
  const panelId = useId();
  const formatted = formatJsonPayload(data);
  const drawerKey = `drawer-${hashKey(`${pathname}|${title}|${status ?? ""}|${formatted}`)}`;
  const open = jsonDrawers[drawerKey] ?? defaultOpen;
  const tokens = tokenizeSnippet(formatted, "json");

  function copy() {
    void triggerCopy(formatted);
  }

  return (
    <div
      data-json-drawer={drawerKey}
      className="docs-snippet overflow-hidden rounded-lg border border-zinc-800/90 border-t-white/15 border-b-zinc-700/70 bg-gradient-to-b from-zinc-900 to-zinc-900/90 shadow-[0_1px_2px_rgba(0,0,0,0.5),0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] light:border-[#d5cfc4] light:from-[#e8e4dc] light:to-[#e4dfd6] light:shadow-[0_1px_2px_rgba(0,0,0,0.06),0_4px_12px_rgba(0,0,0,0.04)]"
    >
      <div className="flex items-center justify-between gap-2 bg-zinc-900/75 px-4 py-1.5 light:bg-[#dfd9ce]">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setJsonDrawer(drawerKey, !open)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-xs font-medium text-zinc-200 transition-colors hover:text-zinc-50 light:text-zinc-800 light:hover:text-zinc-950"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            data-drawer-chevron=""
            className={`docs-drawer-chevron shrink-0 text-zinc-500 transition-transform duration-150 light:text-zinc-600 ${
              open ? "rotate-90 text-orange-300 light:text-orange-700" : ""
            }`}
          >
            <path d="m9 6 6 6-6 6" />
          </svg>
          <span className="truncate">{title}</span>
          {status !== undefined ? (
            <StatusBadge status={status} label={statusLabel} />
          ) : null}
        </button>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${title} JSON`}
          aria-live="polite"
          className={`shrink-0 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors active:translate-y-px active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)] ${
            copyState === "copied"
              ? "border-orange-500/30 border-t-orange-400/40 bg-orange-500/15 text-orange-300 shadow-[0_1px_2px_rgba(0,0,0,0.35)] light:border-orange-600/30 light:bg-orange-500/10 light:text-orange-700 light:shadow-none"
              : "border-zinc-800/80 border-t-zinc-700/60 bg-zinc-900/80 text-zinc-400 shadow-[0_1px_2px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-zinc-800 hover:text-orange-300 light:border-zinc-300 light:bg-[#eae6de] light:text-zinc-600 light:shadow-[0_1px_2px_rgba(0,0,0,0.04)] light:hover:bg-zinc-50 light:hover:text-orange-700"
          }`}
        >
          {snippetCopyLabel(copyState)}
        </button>
      </div>
      <div
        id={panelId}
        data-drawer-panel=""
        hidden={!open}
        className="border-t border-zinc-800/70 light:border-[#d5cfc4]"
      >
        <pre className="max-h-[70vh] overflow-auto bg-zinc-950/60 px-4 py-3.5 text-[12px] leading-[1.55] text-zinc-200 shadow-[inset_0_2px_4px_rgba(0,0,0,0.35)] light:bg-[#e8e4dc] light:text-zinc-800 light:shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]">
          <code>
            {tokens.map((tok, i) =>
              tok.kind === "plain" ? (
                tok.value
              ) : (
                <span key={i} className={`tok-${tok.kind}`}>
                  {tok.value}
                </span>
              ),
            )}
          </code>
        </pre>
      </div>
    </div>
  );
}
