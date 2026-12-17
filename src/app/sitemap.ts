import type { MetadataRoute } from "next";
import { localePath } from "@/lib/i18n";
import { siteConfig } from "@/lib/site-config";
import { SEGMENTS } from "@/lib/segments";
import { listPosts } from "@/lib/news";

// Публичные страницы на двух языках, у каждой — ссылки на обе версии (hreflang).
export function publicPaths(): string[] {
  // Посты: только опубликованные и есть на обоих языках (у sitemap ссылки на обе версии).
  const en = new Set(listPosts("en").filter((p) => !p.draft).map((p) => p.slug));
  const posts = listPosts("ru")
    .filter((p) => !p.draft && en.has(p.slug))
    .map((p) => `/news/${p.slug}`);
  return ["/", "/about", "/team", "/contacts", ...SEGMENTS.map((s) => `/l/${s}`), "/news", ...posts];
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
