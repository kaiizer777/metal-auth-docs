import type { MetadataRoute } from "next";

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

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolveSiteUrl().origin;

  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
