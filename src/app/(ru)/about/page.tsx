import type { Metadata } from "next";
import { texts } from "@/content";
import { pageMetadata } from "@/lib/seo";
import { AboutPage } from "@/components/about-page";

const a = texts("ru").about;
export const metadata: Metadata = pageMetadata("ru", "/about", a.metaTitle, a.metaDescription);

export default function Page() {
  return <AboutPage lang="ru" />;
}
