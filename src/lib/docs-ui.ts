// Pure helpers behind the docs interactive UI (Code tabs, copy fallback,
// SidebarLink active state, SiteSearch matching & ranking, section slugs).
//
// Dependency-free on purpose: no React, no DOM, no Next imports — so this
// module runs under `node --test` with zero new dependencies.

export type CopyOutcome = "copied" | "manual";

// Bounds the active tab index; an empty tab list always resolves to 0.
export function clampTabIndex(active: number, count: number): number {
  if (count <= 0) return 0;
  if (active < 0) return 0;
  return Math.min(active, count - 1);
}

// Clipboard.writeText rejects when the API is missing or permission is
// denied — map that to the manual-copy fallback instead of throwing.
export async function attemptCopy(
  write: () => Promise<void>,
): Promise<CopyOutcome> {
  try {
    await write();
    return "copied";
  } catch {
    return "manual";
  }
}

// Deterministic URL-safe anchor slug for <Section title="..."> headings.
export function slugifySectionTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface SearchLink {
  label: string;
  section: string;
  href: string;
  blurb?: string;
  keywords?: readonly string[];
  parentLabel?: string;
}

export interface TextRange {
  start: number;
  end: number;
}

export interface SearchResult<T extends SearchLink = SearchLink> {
  item: T;
  score: number;
  labelMatches: TextRange[];
  blurbMatches: TextRange[];
}

export interface PreparedSearchEntry<T extends SearchLink = SearchLink> {
  item: T;
  labelLower: string;
  labelWords: string[];
  sectionLower: string;
  parentLower: string;
  blurbLower: string;
  hrefLower: string;
  keywordsLower: string[];
  keywordWords: string[];
  isTopLevel: boolean;
}

function splitWords(text: string): string[] {
  return text.split(/[^a-z0-9]+/).filter(Boolean);
}

export function tokenizeQuery(rawQuery: string): string[] {
  return rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

export function prepareSearchIndex<T extends SearchLink>(
  links: readonly T[],
): PreparedSearchEntry<T>[] {
  return links.map((item) => {
    const labelLower = item.label.toLowerCase();
    const keywordsLower = (item.keywords ?? []).map((k) => k.toLowerCase());
    return {
      item,
      labelLower,
      labelWords: splitWords(labelLower),
      sectionLower: item.section.toLowerCase(),
      parentLower: (item.parentLabel ?? "").toLowerCase(),
      blurbLower: (item.blurb ?? "").toLowerCase(),
      hrefLower: item.href.toLowerCase(),
      keywordsLower,
      keywordWords: keywordsLower.flatMap(splitWords),
      isTopLevel: !item.parentLabel && !item.href.includes("#"),
    };
  });
}

// Bounded Levenshtein distance; returns maxDist + 1 early when exceeded.
function boundedEditDistance(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const prev = new Array<number>(lenB + 1);
  const curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev[j] = j;

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lenB; j++) prev[j] = curr[j];
  }
  return prev[lenB];
}

function bestFuzzyScore(token: string, words: readonly string[]): number {
  if (token.length < 3) return 0;
  const maxDist = token.length >= 6 ? 2 : 1;
  let best = 0;
  for (const word of words) {
    if (word.length < 3) continue;
    const dist = boundedEditDistance(token, word, maxDist);
    if (dist <= maxDist) {
      const candidate = dist === 1 ? 8 : 5;
      if (candidate > best) best = candidate;
    }
  }
  return best;
}

function scoreEntry<T extends SearchLink>(
  entry: PreparedSearchEntry<T>,
  normalizedQuery: string,
  tokens: readonly string[],
): number {
  let score = 0;

  if (entry.labelLower === normalizedQuery) {
    score += 120;
  } else if (entry.labelLower.startsWith(normalizedQuery)) {
    score += 80;
  } else if (entry.labelLower.includes(normalizedQuery)) {
    score += 45;
  }

  for (const token of tokens) {
    let tokenScore = 0;

    if (entry.labelWords.includes(token)) {
      tokenScore += 36;
    } else if (entry.labelWords.some((w) => w.startsWith(token))) {
      tokenScore += 24;
    } else if (entry.labelLower.includes(token)) {
      tokenScore += 16;
    }

    if (entry.keywordsLower.some((k) => k === token)) {
      tokenScore += 24;
    } else if (
      entry.keywordWords.some((w) => w.startsWith(token)) ||
      entry.keywordsLower.some((k) => k.includes(token))
    ) {
      tokenScore += 14;
    }

    if (
      entry.sectionLower.includes(token) ||
      entry.parentLower.includes(token)
    ) {
      tokenScore += 12;
    }

    if (entry.blurbLower.includes(token)) {
      tokenScore += 10;
    }

    if (entry.hrefLower.includes(token)) {
      tokenScore += 6;
    }

    if (tokenScore === 0) {
      const fuzzyLabel = bestFuzzyScore(token, entry.labelWords);
      const fuzzyKw = bestFuzzyScore(token, entry.keywordWords);
      tokenScore = Math.max(fuzzyLabel, fuzzyKw);
    }

    // Multi-term AND semantics: every token must hit at least one field.
    if (tokenScore === 0) return 0;
    score += tokenScore;
  }

  if (entry.isTopLevel) score += 8;
  return score;
}

// Computes sorted, non-overlapping [start, end) highlight ranges using literal
// case-insensitive indexOf (zero RegExp construction on user input).
export function computeHighlightRanges(
  text: string,
  tokens: readonly string[],
): TextRange[] {
  if (!text || tokens.length === 0) return [];
  const lower = text.toLowerCase();
  const raw: TextRange[] = [];

  for (const token of tokens) {
    if (!token) continue;
    let from = 0;
    while (from < lower.length) {
      const idx = lower.indexOf(token, from);
      if (idx === -1) break;
      raw.push({ start: idx, end: idx + token.length });
      from = idx + token.length;
    }
  }

  if (raw.length === 0) return [];
  raw.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: TextRange[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = raw[i];
    if (curr.start <= prev.end) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

// Weighted, multi-term + bounded-fuzzy search with highlight metadata.
export function searchDocs<T extends SearchLink>(
  source: readonly T[] | readonly PreparedSearchEntry<T>[],
  rawQuery: string,
  limit = 8,
): SearchResult<T>[] {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized || limit <= 0) return [];
  const tokens = tokenizeQuery(normalized);
  if (tokens.length === 0) return [];

  const prepared: readonly PreparedSearchEntry<T>[] =
    source.length > 0 && "labelLower" in source[0]
      ? (source as readonly PreparedSearchEntry<T>[])
      : prepareSearchIndex(source as readonly T[]);

  const scored: { entry: PreparedSearchEntry<T>; score: number }[] = [];
  for (const entry of prepared) {
    const score = scoreEntry(entry, normalized, tokens);
    if (score > 0) scored.push({ entry, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.entry.labelLower.localeCompare(b.entry.labelLower),
  );

  return scored.slice(0, limit).map(({ entry, score }) => ({
    item: entry.item,
    score,
    labelMatches: computeHighlightRanges(entry.item.label, tokens),
    blurbMatches: entry.item.blurb
      ? computeHighlightRanges(entry.item.blurb, tokens)
      : [],
  }));
}

// Case-insensitive ranked match over SearchLink entries; empty query matches
// nothing and output is capped so the dropdown stays bounded.
export function matchSearchLinks<T extends SearchLink>(
  links: readonly T[],
  rawQuery: string,
  limit = 8,
): T[] {
  return searchDocs(links, rawQuery, limit).map((r) => r.item);
}

// Steps keyboard selection index through [0, count - 1] with wrap-around.
export function stepActiveIndex(
  current: number,
  delta: number,
  count: number,
): number {
  if (count <= 0) return -1;
  if (current < 0 || current >= count) {
    return delta >= 0 ? 0 : count - 1;
  }
  return (current + delta + count) % count;
}

// Exact-match active rule shared by SidebarLink (mirrors MobileNav).
export function isActivePath(pathname: string | null, href: string): boolean {
  return pathname === href;
}

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface TocBootSnapshot {
  id: string;
  progress: number;
  backToTop: boolean;
}

// Parses the persisted TOC snapshot field-by-field instead of trusting storage.
export function parseTocSnapshot(raw: string | null): TocBootSnapshot | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id.trim() : "";
    if (!id) return null;
    const rawProgress = record.progress;
    const progress =
      typeof rawProgress === "number" && Number.isFinite(rawProgress)
        ? Math.max(0, Math.min(100, rawProgress))
        : 0;
    return { id, progress, backToTop: record.backToTop === true };
  } catch {
    return null;
  }
}

// Keeps a snapshot only when its active heading still exists on the page.
export function resolveTocBootSnapshot(
  raw: string | null,
  validIds: ReadonlySet<string>,
): TocBootSnapshot | null {
  const snapshot = parseTocSnapshot(raw);
  if (!snapshot || !validIds.has(snapshot.id)) return null;
  return snapshot;
}

// Reload/back-forward restore the same document state; SPA navigation does not.
export function shouldRestoreTocSnapshot(navigationType: string): boolean {
  return navigationType === "reload" || navigationType === "back_forward";
}

// The document's navigation entry keeps reporting reload/back_forward across
// later SPA mounts, so the snapshot may only be restored before the first route
// change. Repeated mounts of the same pathname (StrictMode) still count as one.
export function shouldRestoreDocumentSnapshot(
  pathname: string,
  navigationType: string,
  visitedPathnames: Set<string>,
): boolean {
  visitedPathnames.add(pathname);
  if (visitedPathnames.size > 1) return false;
  return shouldRestoreTocSnapshot(navigationType);
}

export interface RawTocHeading {
  id?: string | null;
  text?: string | null;
  level: number;
}

export interface TocHeadingOffset {
  id: string;
  top: number;
}

// Normalizes raw DOM heading descriptors into unique, non-empty h2/h3 TOC items.
export function normalizeTocHeadings(
  raw: readonly RawTocHeading[],
): TocHeading[] {
  const seen = new Set<string>();
  const result: TocHeading[] = [];

  for (const item of raw) {
    if (item.level !== 2 && item.level !== 3) continue;
    const id = item.id?.trim() ?? "";
    const text = item.text?.trim() ?? "";
    if (!id || !text || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, text, level: item.level });
  }

  return result;
}

// Selects the active TOC heading from document/viewport offsets.
export function selectActiveTocHeading(
  headings: readonly TocHeadingOffset[],
  scrollY = 0,
  offset = 112,
  atBottom = false,
): string | null {
  if (headings.length === 0) return null;
  if (atBottom) return headings[headings.length - 1].id;

  const threshold = scrollY + offset;
  let active = headings[0].id;
  for (const heading of headings) {
    if (heading.top <= threshold) {
      active = heading.id;
    } else {
      break;
    }
  }
  return active;
}

// Returns true only when the document is actually scrollable and near the bottom.
export function isScrolledToBottom(
  scrollY: number,
  scrollHeight: number,
  innerHeight: number,
  threshold = 24,
): boolean {
  if (scrollHeight <= innerHeight + threshold) return false;
  return scrollY > 0 && innerHeight + scrollY >= scrollHeight - threshold;
}

// Computes clamped [0, 100] reading progress from viewport metrics.
export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  innerHeight: number,
): number {
  const maxScroll = scrollHeight - innerHeight;
  if (maxScroll <= 0) return 0;
  const raw = Math.round((scrollY / maxScroll) * 100);
  return Math.max(0, Math.min(100, raw));
}

export interface NavRouteLink {
  href: string;
  label: string;
  blurb?: string;
}

export interface NavRouteSection {
  title: string;
  links: readonly NavRouteLink[];
}

export interface FlatNavRoute {
  href: string;
  label: string;
  blurb?: string;
  section: string;
}

// Strips query/hash fragments and trailing slashes (preserving root "/").
export function normalizeDocPathname(
  pathname: string | null | undefined,
): string {
  if (!pathname) return "";
  const trimmed = pathname.trim();
  if (!trimmed) return "";
  const hashIdx = trimmed.indexOf("#");
  const queryIdx = trimmed.indexOf("?");
  const cut =
    hashIdx === -1
      ? queryIdx
      : queryIdx === -1
        ? hashIdx
        : Math.min(hashIdx, queryIdx);
  const base = cut === -1 ? trimmed : trimmed.slice(0, cut);
  if (!base) return "";
  const stripped = base.replace(/\/+$/, "");
  return stripped === "" ? "/" : stripped;
}

// Flattens nav sections into ordered unique page routes (excluding #hash links).
export function flattenNavRoutes(
  sections: readonly NavRouteSection[],
): FlatNavRoute[] {
  const seen = new Set<string>();
  const result: FlatNavRoute[] = [];

  for (const section of sections) {
    for (const link of section.links) {
      if (link.href.includes("#")) continue;
      const norm = normalizeDocPathname(link.href);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      result.push({
        href: link.href,
        label: link.label,
        blurb: link.blurb,
        section: section.title,
      });
    }
  }

  return result;
}

// Matches pathname against nav sections: exact non-hash, then hash-stripped, then longest prefix.
export function resolveNavMatch(
  sections: readonly NavRouteSection[],
  pathname: string | null | undefined,
): FlatNavRoute | null {
  const normPath = normalizeDocPathname(pathname);
  if (!normPath) return null;

  let hashStrippedMatch: FlatNavRoute | null = null;
  let longestPrefixMatch: FlatNavRoute | null = null;
  let longestPrefixLen = -1;

  for (const section of sections) {
    for (const link of section.links) {
      const hasHash = link.href.includes("#");
      const normLink = normalizeDocPathname(link.href);
      if (!normLink) continue;

      if (normLink === normPath) {
        if (!hasHash) {
          return {
            href: link.href,
            label: link.label,
            blurb: link.blurb,
            section: section.title,
          };
        }
        if (!hashStrippedMatch) {
          hashStrippedMatch = {
            href: link.href,
            label: link.label,
            blurb: link.blurb,
            section: section.title,
          };
        }
        continue;
      }

      if (
        !hasHash &&
        normLink !== "/" &&
        normPath.startsWith(`${normLink}/`) &&
        normLink.length > longestPrefixLen
      ) {
        longestPrefixLen = normLink.length;
        longestPrefixMatch = {
          href: link.href,
          label: link.label,
          blurb: link.blurb,
          section: section.title,
        };
      }
    }
  }

  return hashStrippedMatch ?? longestPrefixMatch;
}

export function resolveBreadcrumbs(
  sections: readonly NavRouteSection[],
  pathname: string | null | undefined,
): readonly [string, string] | null {
  const match = resolveNavMatch(sections, pathname);
  return match ? [match.section, match.label] : null;
}

export function resolvePager(
  sections: readonly NavRouteSection[],
  pathname: string | null | undefined,
): { prev: FlatNavRoute | null; next: FlatNavRoute | null } | null {
  const match = resolveNavMatch(sections, pathname);
  if (!match) return null;

  const flat = flattenNavRoutes(sections);
  const matchNorm = normalizeDocPathname(match.href);
  const idx = flat.findIndex(
    (item) => normalizeDocPathname(item.href) === matchNorm,
  );
  if (idx === -1) return null;

  return {
    prev: idx > 0 ? flat[idx - 1] : null,
    next: idx < flat.length - 1 ? flat[idx + 1] : null,
  };
}
