import { test } from "node:test";
import assert from "node:assert/strict";
import {
  attemptCopy,
  clampTabIndex,
  computeHighlightRanges,
  flattenNavRoutes,
  isActivePath,
  isScrolledToBottom,
  matchSearchLinks,
  normalizeDocPathname,
  normalizeTocHeadings,
  prepareSearchIndex,
  resolveBreadcrumbs,
  resolvePager,
  searchDocs,
  selectActiveTocHeading,
  slugifySectionTitle,
  stepActiveIndex,
} from "./docs-ui";

test("clamps active index to last tab", () => {
  assert.equal(clampTabIndex(9, 3), 2);
});

test("keeps in-range index", () => {
  assert.equal(clampTabIndex(1, 3), 1);
});

test("floors negative index at zero", () => {
  assert.equal(clampTabIndex(-2, 3), 0);
});

test("empty tab list resolves to zero", () => {
  assert.equal(clampTabIndex(0, 0), 0);
  assert.equal(clampTabIndex(5, 0), 0);
});

test("copy success reports copied", async () => {
  assert.equal(
    await attemptCopy(() => Promise.resolve()),
    "copied",
  );
});

test("copy denial falls back to manual", async () => {
  assert.equal(
    await attemptCopy(() => Promise.reject(new Error("denied"))),
    "manual",
  );
});

const links = [
  { label: "TOTP / 2FA", section: "Guides", href: "/docs/totp" },
  {
    label: "Sessions",
    section: "Concepts",
    href: "/docs/sessions",
    blurb: "Dual timeouts and rotation",
  },
];

test("search matches label", () => {
  assert.deepEqual(
    matchSearchLinks(links, "totp").map((l) => l.href),
    ["/docs/totp"],
  );
});

test("search matches blurb", () => {
  assert.deepEqual(
    matchSearchLinks(links, "rotation").map((l) => l.href),
    ["/docs/sessions"],
  );
});

test("search with no hits returns empty", () => {
  assert.deepEqual(matchSearchLinks(links, "zzz-no-such-page"), []);
});

test("blank query returns empty", () => {
  assert.deepEqual(matchSearchLinks(links, "   "), []);
});

test("search output stays capped", () => {
  const many = Array.from({ length: 20 }, (_, i) => ({
    label: `Page ${i}`,
    section: "Guides",
    href: `/docs/p${i}`,
  }));
  assert.equal(matchSearchLinks(many, "page").length, 8);
});

test("exact pathname is active", () => {
  assert.equal(isActivePath("/docs/totp", "/docs/totp"), true);
});

test("prefix pathname is not active", () => {
  assert.equal(isActivePath("/docs/totp/extra", "/docs/totp"), false);
});

test("null pathname is not active", () => {
  assert.equal(isActivePath(null, "/docs/totp"), false);
});

test("slugifies section titles into URL-safe anchors", () => {
  assert.equal(slugifySectionTitle("CSRF & rate-limit behavior"), "csrf-rate-limit-behavior");
  assert.equal(slugifySectionTitle("  Alias paths (/api/auth) "), "alias-paths-api-auth");
});

test("ranks exact label above prefix, keyword, and blurb hits", () => {
  const index = prepareSearchIndex([
    {
      label: "Middleware",
      section: "Guides",
      href: "/docs/middleware",
      blurb: "Session and CSRF guards",
    },
    {
      label: "Sessions",
      section: "Guides",
      href: "/docs/sessions",
      blurb: "128-bit IDs and timeouts",
    },
    {
      label: "Session timeouts",
      section: "Guides",
      href: "/docs/sessions#timeouts",
      parentLabel: "Sessions",
      blurb: "Idle and absolute windows",
    },
  ]);

  const results = searchDocs(index, "sessions");
  assert.equal(results[0].item.href, "/docs/sessions");
  assert.equal(results[1].item.href, "/docs/sessions#timeouts");
});

test("supports multi-term AND matching across fields", () => {
  const index = prepareSearchIndex([
    {
      label: "OAuth",
      section: "Guides",
      href: "/docs/oauth",
      blurb: "Seven providers; PKCE, state defense",
      keywords: ["pkce", "google"],
    },
    {
      label: "TOTP / 2FA",
      section: "Guides",
      href: "/docs/totp",
      blurb: "RFC 6238 codes",
    },
  ]);

  const hits = searchDocs(index, "oauth pkce");
  assert.deepEqual(
    hits.map((h) => h.item.href),
    ["/docs/oauth"],
  );
  assert.deepEqual(searchDocs(index, "oauth totp"), []);
});

test("matches bounded 1-char typos via fuzzy fallback", () => {
  const hits = searchDocs(links, "sessons");
  assert.deepEqual(
    hits.map((h) => h.item.href),
    ["/docs/sessions"],
  );
});

test("merges overlapping highlight ranges without regex", () => {
  assert.deepEqual(computeHighlightRanges("OAuth PKCE", ["oa", "oauth", "pkce"]), [
    { start: 0, end: 5 },
    { start: 6, end: 10 },
  ]);
  assert.deepEqual(computeHighlightRanges("", ["a"]), []);
});

test("steps active index with wrap-around and empty guard", () => {
  assert.equal(stepActiveIndex(-1, 1, 4), 0);
  assert.equal(stepActiveIndex(-1, -1, 4), 3);
  assert.equal(stepActiveIndex(3, 1, 4), 0);
  assert.equal(stepActiveIndex(0, -1, 4), 3);
  assert.equal(stepActiveIndex(0, 1, 0), -1);
});

test("normalizeTocHeadings filters invalid levels, blanks, and duplicate IDs", () => {
  const headings = normalizeTocHeadings([
    { id: "intro", text: " Introduction ", level: 2 },
    { id: "intro", text: "Duplicate", level: 2 },
    { id: "", text: "Missing ID", level: 2 },
    { id: "h1", text: "Page Title", level: 1 },
    { id: "sub", text: "Details", level: 3 },
    { id: "empty-text", text: "   ", level: 3 },
  ]);
  assert.deepEqual(headings, [
    { id: "intro", text: "Introduction", level: 2 },
    { id: "sub", text: "Details", level: 3 },
  ]);
});

test("selectActiveTocHeading handles empty, top, mid-scroll, and bottom states", () => {
  assert.equal(selectActiveTocHeading([]), null);
  const offsets = [
    { id: "a", top: 120 },
    { id: "b", top: 480 },
    { id: "c", top: 900 },
  ];
  assert.equal(selectActiveTocHeading(offsets, 0, 100, false), "a");
  assert.equal(selectActiveTocHeading(offsets, 400, 100, false), "b");
  assert.equal(selectActiveTocHeading(offsets, 100, 100, true), "c");
});

test("isScrolledToBottom ignores short non-scrollable pages", () => {
  assert.equal(isScrolledToBottom(0, 800, 800), false);
  assert.equal(isScrolledToBottom(0, 820, 800), false);
  assert.equal(isScrolledToBottom(0, 2000, 800), false);
  assert.equal(isScrolledToBottom(1180, 2000, 800), true);
});

test("nested-route breadcrumbs and pager resolve trailing slashes, sub-routes, and hashes", () => {
  const sections = [
    {
      title: "Start",
      links: [
        { href: "/docs/getting-started", label: "Getting started" },
        { href: "/docs/oauth", label: "OAuth" },
        { href: "/docs/oauth#google", label: "Google" },
        { href: "/docs/oauth/providers", label: "OAuth Providers" },
        { href: "/docs/oauth", label: "OAuth Duplicate" },
      ],
    },
    {
      title: "API",
      links: [{ href: "/docs/reference", label: "Reference" }],
    },
  ];

  assert.equal(normalizeDocPathname("/docs/oauth/?tab=1#top"), "/docs/oauth");
  assert.equal(normalizeDocPathname("/"), "/");
  assert.equal(normalizeDocPathname(null), "");

  assert.equal(flattenNavRoutes(sections).length, 4);
  assert.deepEqual(resolveBreadcrumbs(sections, "/docs/oauth/"), ["Start", "OAuth"]);
  assert.deepEqual(resolveBreadcrumbs(sections, "/docs/oauth/providers/custom"), [
    "Start",
    "OAuth Providers",
  ]);
  assert.equal(resolveBreadcrumbs(sections, "/docs/oauth2"), null);
  assert.equal(resolveBreadcrumbs(sections, "/unknown"), null);

  const pager = resolvePager(sections, "/docs/oauth/custom-step");
  assert.equal(pager?.prev?.href, "/docs/getting-started");
  assert.equal(pager?.next?.href, "/docs/oauth/providers");
  assert.equal(resolvePager(sections, "/unknown"), null);
});
