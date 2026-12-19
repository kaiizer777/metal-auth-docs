import type { MetadataRoute } from "next";
import { NAV_SECTIONS } from "@/nav";

const DEFAULT_SITE_URL = "https://metal-auth-docs.workers.dev";

function resolveSiteUrl(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return new URL(DEFAULT_SITE_URL);

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return new URL(DEFAULT_SITE_URL);
    }
    return new URL(parsed.origin);
  } catch {
    return new URL(DEFAULT_SITE_URL);
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = resolveSiteUrl().origin;
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];

  for (const section of NAV_SECTIONS) {
    for (const link of section.links) {
      if (link.href === "/" || link.href === "/docs") continue;
      if (seen.has(link.href)) continue;

      seen.add(link.href);
      entries.push({
        url: `${baseUrl}${link.href}`,
        changeFrequency: "weekly",
        priority: link.href === "/docs/getting-started" ? 1 : 0.8,
      });
    }
  }

  return entries;
}
