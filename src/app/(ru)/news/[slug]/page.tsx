import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPost, listPosts } from "@/lib/news";
import { pageMetadata } from "@/lib/seo";
import { NewsPostPage } from "@/components/news-pages";

// Страница блокирующая: пост читается из файла, неизвестный адрес — сразу 404.
export const instant = false;

// С Cache Components нужен хотя бы один адрес. Пока опубликованных постов нет
// (на проде все черновики) — служебный адрес, он отдаёт 404.
export function generateStaticParams() {
  const slugs = listPosts("ru").map((p) => ({ slug: p.slug }));
  return slugs.length ? slugs : [{ slug: "none" }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = getPost("ru", (await params).slug);
  if (!post) return {};
  // Черновик не индексируется, даже если его кто-то увидит в разработке.
  return { ...pageMetadata("ru", `/news/${post.slug}`, post.title, post.summary), ...(post.draft ? { robots: { index: false } } : {}) };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const post = getPost("ru", (await params).slug);
  if (!post) notFound();
  return <NewsPostPage post={post} lang="ru" />;
}
