import "server-only";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Lang } from "@/lib/i18n";
import { parsePost, type Post } from "@/lib/news-parse";

// Посты блога: src/content/news/{slug}.{ru|en}.md с frontmatter (title, date, lang, summary, cover?, draft).
// Черновики (draft: true) видны только в разработке; на проде — только draft: false.
const DIR = join(process.cwd(), "src/content/news");

export function showDrafts(): boolean {
  return process.env.NODE_ENV !== "production";
}

let cache: Post[] | null = null;

function allPosts(): Post[] {
  if (cache && process.env.NODE_ENV === "production") return cache;
  const files = readdirSync(DIR).filter((f) => /^[a-z0-9-]+\.(ru|en)\.md$/.test(f));
  cache = files.map((f) => parsePost(f, readFileSync(join(DIR, f), "utf8")));
  return cache;
}

// Посты языка: новые сверху, посты без даты (черновики) — в конце.
export function listPosts(lang: Lang): Post[] {
  return allPosts()
    .filter((p) => p.lang === lang && (showDrafts() || !p.draft))
    .sort((a, b) => (b.time ?? -Infinity) - (a.time ?? -Infinity) || a.slug.localeCompare(b.slug));
}

export function getPost(lang: Lang, slug: string): Post | null {
  return listPosts(lang).find((p) => p.slug === slug) ?? null;
}

export type { Post };

// Для proxy: есть ли такой пост. Если файлы постов недоступны — считаем, что есть
// (страница сама покажет «не найдено»), чтобы не уронить запрос.
export function postExists(lang: Lang, slug: string): boolean {
  try {
    return getPost(lang, slug) !== null;
  } catch {
    return true;
  }
}
