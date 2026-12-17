import { texts } from "@/content";
import { localePath, type Lang } from "@/lib/i18n";
import { listPosts } from "@/lib/news";
import { siteConfig } from "@/lib/site-config";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// RSS 2.0 ленты новостей. Посты без даты (черновики) в RSS не попадают.
export function rssResponse(lang: Lang): Response {
  const n = texts(lang).news;
  const link = `${siteConfig.url}${localePath(lang, "/news")}`;
  const items = listPosts(lang)
    .filter((p) => !p.draft && p.time !== null)
    .map((p) => {
      const url = `${siteConfig.url}${localePath(lang, `/news/${p.slug}`)}`;
      return `<item><title>${esc(p.title)}</title><link>${url}</link><guid>${url}</guid><pubDate>${new Date(p.time!).toUTCString()}</pubDate><description>${esc(p.summary)}</description></item>`;
    })
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${esc(n.rssTitle)}</title><link>${link}</link><description>${esc(n.metaDescription)}</description><language>${lang}</language><atom:link href="${link}/rss.xml" rel="self" type="application/rss+xml"/>${items}</channel></rss>`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
