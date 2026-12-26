"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { snippetSyncStorageKey } from "@/lib/snippet-ui";

export type DocsTheme = "dark" | "light";

export interface DocsUISnapshot {
  readonly theme: DocsTheme;
  readonly codeTabs: Readonly<Record<string, string>>;
  readonly sidebarToggles: Readonly<Record<string, boolean>>;
  readonly jsonDrawers: Readonly<Record<string, boolean>>;
}

export interface DocsUIContextValue extends DocsUISnapshot {
  setTheme: (theme: DocsTheme) => void;
  getCodeTabLabel: (syncKey: string | undefined) => string | undefined;
  setCodeTabLabel: (syncKey: string | undefined, label: string) => void;
  setSidebarToggle: (title: string, open: boolean) => void;
  setJsonDrawer: (key: string, open: boolean) => void;
}

const THEME_STORAGE_KEY = "metal-auth-docs:theme";
const SIDEBAR_STORAGE_KEY = "metal-auth-docs:sidebar-toggles";
const JSON_DRAWER_STORAGE_KEY = "metal-auth-docs:json-drawers";
const CODE_TAB_PREFIX = "metal-auth-docs:code-tab:";
const DB_ENGINE_STORAGE_KEY = "metal-auth-docs:code-tab:db-engine";
const CODE_LANG_STORAGE_KEY = "metal-auth-docs:code-lang";

const SERVER_SNAPSHOT: DocsUISnapshot = {
  theme: "dark",
  codeTabs: {},
  sidebarToggles: {},
  jsonDrawers: {},
};

const listeners = new Set<() => void>();
let currentSnapshot: DocsUISnapshot | null = null;

function setCookie(name: string, value: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)};path=/;max-age=31536000;SameSite=Lax`;
}

function readThemeFromStorage(): DocsTheme {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function readBooleanMapFromStorage(storageKey: string): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "boolean") result[k] = v;
    }
    return result;
  } catch {
    return {};
  }
}

function readCodeTabsFromStorage(): Record<string, string> {
  const result: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(CODE_TAB_PREFIX)) continue;
      const val = window.localStorage.getItem(key);
      if (val !== null) result[key] = val;
    }
  } catch {
    // Ignore storage access errors in restricted/private contexts.
  }
  return result;
}

function readSnapshotFromStorage(): DocsUISnapshot {
  return {
    theme: readThemeFromStorage(),
    codeTabs: readCodeTabsFromStorage(),
    sidebarToggles: readBooleanMapFromStorage(SIDEBAR_STORAGE_KEY),
    jsonDrawers: readBooleanMapFromStorage(JSON_DRAWER_STORAGE_KEY),
  };
}

function getClientSnapshot(): DocsUISnapshot {
  if (currentSnapshot === null) {
    currentSnapshot = readSnapshotFromStorage();
  }
  return currentSnapshot;
}

function getServerSnapshot(): DocsUISnapshot {
  return SERVER_SNAPSHOT;
}

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function syncDomPreferences(storageKey: string, label: string) {
  if (typeof document === "undefined") return;

  if (storageKey === DB_ENGINE_STORAGE_KEY) {
    document.documentElement.dataset.dbEngine = label;
    setCookie("metal-auth-docs-db-engine", label);
    return;
  }

  if (!storageKey.endsWith("-language")) return;

  document.documentElement.dataset.codeLang = label;
  setCookie("metal-auth-docs-code-lang", label);
  try {
    window.localStorage.setItem(CODE_LANG_STORAGE_KEY, label);
  } catch {
    // Ignore storage quota/access errors.
  }
}

function syncSnapshotToDom(snapshot: DocsUISnapshot) {
  if (typeof document === "undefined") return;

  document.documentElement.dataset.theme = snapshot.theme;

  const dbEngine = snapshot.codeTabs[DB_ENGINE_STORAGE_KEY];
  if (dbEngine) {
    document.documentElement.dataset.dbEngine = dbEngine;
  }

  try {
    const codeLang = window.localStorage.getItem(CODE_LANG_STORAGE_KEY);
    if (codeLang) {
      document.documentElement.dataset.codeLang = codeLang;
    }
  } catch {
    // Ignore storage access errors in restricted/private contexts.
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (e: StorageEvent) => {
    if (
      e.key === null ||
      e.key === THEME_STORAGE_KEY ||
      e.key === SIDEBAR_STORAGE_KEY ||
      e.key === JSON_DRAWER_STORAGE_KEY ||
      e.key === CODE_LANG_STORAGE_KEY ||
      e.key.startsWith(CODE_TAB_PREFIX)
    ) {
      currentSnapshot = readSnapshotFromStorage();
      syncSnapshotToDom(currentSnapshot);
      emitChange();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }

  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function updateTheme(theme: DocsTheme) {
  const prev = getClientSnapshot();
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota/access errors.
  }
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
    setCookie("metal-auth-docs-theme", theme);
  }
  if (prev.theme === theme) return;
  currentSnapshot = { ...prev, theme };
  emitChange();
}

function updateCodeTab(syncKey: string | undefined, label: string) {
  const storageKey = snippetSyncStorageKey(syncKey);
  if (!storageKey) return;
  try {
    window.localStorage.setItem(storageKey, label);
  } catch {
    // Ignore storage quota/access errors.
  }
  syncDomPreferences(storageKey, label);
  const prev = getClientSnapshot();
  if (prev.codeTabs[storageKey] === label) return;
  currentSnapshot = {
    ...prev,
    codeTabs: { ...prev.codeTabs, [storageKey]: label },
  };
  emitChange();
}

function updateSidebarToggle(title: string, open: boolean) {
  const prev = getClientSnapshot();
  if (prev.sidebarToggles[title] === open) return;
  const nextToggles = { ...prev.sidebarToggles, [title]: open };
  try {
    window.localStorage.setItem(
      SIDEBAR_STORAGE_KEY,
      JSON.stringify(nextToggles),
    );
  } catch {
    // Ignore storage quota/access errors.
  }
  currentSnapshot = { ...prev, sidebarToggles: nextToggles };
  emitChange();
}

function updateJsonDrawer(key: string, open: boolean) {
  const prev = getClientSnapshot();
  if (prev.jsonDrawers[key] === open) return;
  const nextDrawers = { ...prev.jsonDrawers, [key]: open };
  try {
    window.localStorage.setItem(
      JSON_DRAWER_STORAGE_KEY,
      JSON.stringify(nextDrawers),
    );
  } catch {
    // Ignore storage quota/access errors.
  }
  currentSnapshot = { ...prev, jsonDrawers: nextDrawers };
  emitChange();
}

const DocsUIContext = createContext<DocsUIContextValue | null>(null);

export function DocsUIProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const bootReleasedRef = useRef(false);
  const bootRafRef = useRef<number | null>(null);

  // Release the hydration transition lock once after the client snapshot commits.
  useEffect(() => {
    if (
      bootReleasedRef.current ||
      bootRafRef.current !== null ||
      snapshot === SERVER_SNAPSHOT
    ) {
      return;
    }
    bootRafRef.current = window.requestAnimationFrame(() => {
      bootRafRef.current = null;
      bootReleasedRef.current = true;
      delete document.documentElement.dataset.hydrating;
      document.getElementById("metal-auth-sidebar-boot")?.remove();
      document.getElementById("metal-auth-toc-boot")?.remove();
      document.getElementById("metal-auth-code-boot")?.remove();
      document.getElementById("metal-auth-drawer-boot")?.remove();
    });
  }, [snapshot]);

  useEffect(() => {
    return () => {
      if (bootRafRef.current !== null) {
        window.cancelAnimationFrame(bootRafRef.current);
        bootRafRef.current = null;
      }
    };
  }, []);

  const value = useMemo<DocsUIContextValue>(
    () => ({
      theme: snapshot.theme,
      codeTabs: snapshot.codeTabs,
      sidebarToggles: snapshot.sidebarToggles,
      jsonDrawers: snapshot.jsonDrawers,
      setTheme: updateTheme,
      getCodeTabLabel: (syncKey) => {
        const storageKey = snippetSyncStorageKey(syncKey);
        return storageKey ? snapshot.codeTabs[storageKey] : undefined;
      },
      setCodeTabLabel: updateCodeTab,
      setSidebarToggle: updateSidebarToggle,
      setJsonDrawer: updateJsonDrawer,
    }),
    [snapshot],
  );

  return (
    <DocsUIContext.Provider value={value}>{children}</DocsUIContext.Provider>
  );
}

export function useDocsUI(): DocsUIContextValue {
  const ctx = useContext(DocsUIContext);
  if (!ctx) {
    throw new Error("useDocsUI must be used within DocsUIProvider");
  }
  return ctx;
}
