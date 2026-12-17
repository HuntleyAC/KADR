import type { Metadata } from "next";
import { Suspense } from "react";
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

// params читаются внутри Suspense: так переход по ссылке остаётся мгновенным (Next.js 16).
// Все 4 сегмента пререндерятся (generateStaticParams), поэтому в HTML страница целиком.
export default function Page({ params }: { params: Promise<{ segment: string }> }) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Landing params={params} />
    </Suspense>
  );
}

async function Landing({ params }: { params: Promise<{ segment: string }> }) {
  const { segment } = await params;
  // Только 4 сегмента, остальные адреса — 404 (настоящий статус ставит src/proxy.ts).
  if (!isSegment(segment)) notFound();
  return <LandingPage segment={segment} lang="en" />;
}
