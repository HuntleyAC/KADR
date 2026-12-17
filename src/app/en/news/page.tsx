import type { Metadata } from "next";
import { texts } from "@/content";
import { pageMetadata } from "@/lib/seo";
import { NewsListPage } from "@/components/news-pages";

const n = texts("en").news;
export const metadata: Metadata = {
  ...pageMetadata("en", "/news", n.metaTitle, n.metaDescription),
  alternates: { ...pageMetadata("en", "/news", n.metaTitle, n.metaDescription).alternates, types: { "application/rss+xml": "/en/news/rss.xml" } },
};

export default function Page() {
  return <NewsListPage lang="en" />;
}
