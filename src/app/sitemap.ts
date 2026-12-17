import type { MetadataRoute } from "next";
import { localePath } from "@/lib/i18n";
import { siteConfig } from "@/lib/site-config";
import { SEGMENTS } from "@/lib/segments";

// Публичные страницы на двух языках, у каждой — ссылки на обе версии (hreflang).
export function publicPaths(): string[] {
  return ["/", "/about", "/team", "/contacts", ...SEGMENTS.map((s) => `/l/${s}`)];
}

export default function sitemap(): MetadataRoute.Sitemap {
  const abs = (p: string) => `${siteConfig.url}${p === "/" ? "" : p}`;
  return publicPaths().flatMap((path) =>
    (["ru", "en"] as const).map((lang) => ({
      url: abs(localePath(lang, path)),
      alternates: { languages: { ru: abs(localePath("ru", path)), en: abs(localePath("en", path)) } },
    })),
  );
}
