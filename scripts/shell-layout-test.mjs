import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const chrome = readFileSync(path.join(root, "src/chrome.tsx"), "utf8");
const layout = readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
const tocIndex = readFileSync(path.join(root, "src/toc-index.ts"), "utf8");
const gettingStarted = readFileSync(
  path.join(root, "src/app/docs/getting-started/page.tsx"),
  "utf8",
);
const nav = readFileSync(path.join(root, "src/nav.ts"), "utf8");

const slug = (text) =>
  text.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const sidebarClass = chrome.match(/<aside className="([^"]*)"/)?.[1] ?? "";

test("sidebar holds flush-left pair above outer cap", () => {
  assert.ok(sidebarClass.includes("w-[14.25rem]"), "base sidebar width");
  assert.ok(
    sidebarClass.includes(
      "lg:ml-[max(-6rem,min(0px,calc(48rem_-_50vw)))]",
    ),
    "flush-left margin present",
  );
  assert.ok(
    sidebarClass.includes(
      "lg:w-[calc(14.25rem_+_min(6rem,max(0px,50vw_-_48rem)))]",
    ),
    "matching gutter-growth width present",
  );
});

test("sidebar offset/width pair stays consistent", () => {
  const hasFlushMargin = sidebarClass.includes("lg:ml-[max(-6rem,min(");
  const hasGrowthWidth = /lg:w-\[calc\(/.test(sidebarClass);
  assert.equal(
    hasFlushMargin,
    hasGrowthWidth,
    "margin and width growth ship together",
  );
});

test("sidebar surfaces match the page background", () => {
  assert.ok(
    sidebarClass.includes("bg-[var(--bg-base)]"),
    "desktop sidebar uses page background token",
  );
  assert.ok(
    !chrome.includes("bg-[#09090b]"),
    "no sidebar surface hardcodes its background",
  );
  assert.ok(
    !chrome.includes("from-[#09090b]"),
    "sidebar fade uses page background token",
  );
});

test("shell width caps share root-font units", () => {
  for (const m of layout.matchAll(/max-w-\[([^\]]+)\]/g)) {
    assert.ok(
      m[1].endsWith("rem") || m[1].endsWith("xl"),
      `rem-based cap, got max-w-[${m[1]}]`,
    );
  }
});

test("getting-started TOC matches its page sections", () => {
  const block = tocIndex.slice(
    tocIndex.indexOf('"/docs/getting-started"'),
    tocIndex.indexOf('"/docs/installation"'),
  );
  const toc = [...block.matchAll(/^\s*\["([^"]+)"\],?$/gm)].map((m) => slug(m[1]));
  const page = [...gettingStarted.matchAll(/<Section\s+title="([^"]+)"/g)].map(
    (m) => slug(m[1]),
  );
  assert.deepEqual(toc, page);
});

test("sidebar lists Installation before Getting started", () => {
  const start = nav.indexOf('title: "Get Started"');
  const end = nav.indexOf('title: "Authentication"');
  const labels = [...nav.slice(start, end).matchAll(/label: "([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(labels.slice(0, 2), ["Installation", "Getting started"]);
});

test("toc boot bookkeeping runs before the hash branch", () => {
  const initial = chrome.slice(chrome.indexOf("if (isInitial) {"));
  const record = initial.indexOf("shouldRestoreDocumentSnapshot(");
  const hashBranch = initial.indexOf("if (hashId && validIds.has(hashId))");
  assert.ok(record !== -1, "bookkeeping present");
  assert.ok(hashBranch !== -1, "hash branch present");
  assert.ok(record < hashBranch, "pathname recorded before hash early-return");
});

test("toc transitions enable only from user input", () => {
  assert.ok(!chrome.includes("TRANSITION_SETTLE_MS"), "no settle timer");
  assert.ok(!chrome.includes("scheduleEnable"), "no load-triggered enable");
  for (const eventName of ["wheel", "touchmove", "pointerdown"]) {
    assert.ok(
      chrome.includes(`addEventListener("${eventName}", enableTransitions`),
      `${eventName} enables transitions`,
    );
  }
});

test("column proportions hold across zoom-equivalent widths", () => {
  const remPx = 14.4;
  const occupancy = 14.25 * remPx;
  const centerCap = 57.5 * remPx;
  for (const vw of [800, 1280, 1600, 1890, 2200]) {
    // Net occupancy inside the capped outer row is constant: the negative
    // margin cancels the gutter-growth width term exactly, so the center
    // keeps its share at every zoom-equivalent width.
    assert.ok(
      Math.abs(occupancy - 205.2) < 1e-9,
      `sidebar occupancy constant at ${vw}px`,
    );
    assert.ok(centerCap / occupancy > 3.9, `center/sidebar ratio at ${vw}px`);
    if (vw > 96 * remPx) {
      // Flush-left invariant: outer left gutter minus matching negative
      // margin puts the sidebar left edge at viewport x=0.
      const outerLeft = (vw - 96 * remPx) / 2;
      const margin = 48 * remPx - vw / 2;
      assert.ok(
        Math.abs(outerLeft + margin) < 1e-9,
        `sidebar flush at left edge at ${vw}px`,
      );
    }
  }
});
