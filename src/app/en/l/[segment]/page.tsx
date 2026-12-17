import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { landing } from "@/content/landings";
import { pageMetadata } from "@/lib/seo";
import { isSegment, SEGMENTS } from "@/lib/segments";
import { LandingPage } from "@/components/landing-page";

export function generateStaticParams() {
  return SEGMENTS.map((segment) => ({ segment }));
}

export async function generateMetadata({ params }: { params: Promise<{ segment: string }> }): Promise<Metadata> {
  const { segment } = await params;
  if (!isSegment(segment)) return {};
  const c = landing(segment, "en");
  return pageMetadata("en", `/l/${segment}`, c.metaTitle, c.metaDescription);
}

// Страница блокирующая: приходит целиком, без заглушки — иначе футер на мгновение
// оказывается вверху экрана и прыгает вниз (CLS в Lighthouse). Все 4 сегмента
// пререндерятся (generateStaticParams).
export const instant = false;

export default async function Page({ params }: { params: Promise<{ segment: string }> }) {
  const { segment } = await params;
  // Только 4 сегмента, остальные адреса — 404 (настоящий статус ставит src/proxy.ts).
  if (!isSegment(segment)) notFound();
  return <LandingPage segment={segment} lang="en" />;
}
