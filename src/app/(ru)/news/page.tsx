import type { Metadata } from "next";
import { texts } from "@/content";
import { pageMetadata } from "@/lib/seo";
import { NewsListPage } from "@/components/news-pages";

const n = texts("ru").news;
export const metadata: Metadata = {
  ...pageMetadata("ru", "/news", n.metaTitle, n.metaDescription),
  alternates: { ...pageMetadata("ru", "/news", n.metaTitle, n.metaDescription).alternates, types: { "application/rss+xml": "/news/rss.xml" } },
};

export default function Page() {
  return <NewsListPage lang="ru" />;
}
