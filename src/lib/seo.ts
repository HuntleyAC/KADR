import type { Metadata } from "next";
import { texts } from "@/content";
import { alternates, type Lang } from "@/lib/i18n";
import { siteConfig } from "@/lib/site-config";

// Общие метаданные корневого layout языка: шаблон заголовка, описание, Open Graph.
export function rootMetadata(lang: Lang): Metadata {
  const m = texts(lang).meta;
  return {
    metadataBase: new URL(siteConfig.url),
    title: { default: m.title, template: `%s — KADR` },
    description: m.description,
    openGraph: {
      type: "website",
      siteName: "KADR",
      locale: lang === "ru" ? "ru_RU" : "en_US",
      alternateLocale: lang === "ru" ? "en_US" : "ru_RU",
      title: m.title,
      description: m.description,
    },
  };
}

// Метаданные страницы: заголовок, описание и hreflang обеих версий.
export function pageMetadata(lang: Lang, path: string, title: string, description: string): Metadata {
  return {
    title,
    description,
    alternates: alternates(lang, path),
    // openGraph страницы заменяет весь openGraph layout — повторяем общие поля.
    openGraph: {
      type: "website",
      siteName: "KADR",
      locale: lang === "ru" ? "ru_RU" : "en_US",
      title,
      description,
      url: alternates(lang, path).canonical,
    },
  };
}
