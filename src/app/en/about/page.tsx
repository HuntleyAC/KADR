import type { Metadata } from "next";
import { texts } from "@/content";
import { pageMetadata } from "@/lib/seo";
import { AboutPage } from "@/components/about-page";

const a = texts("en").about;
export const metadata: Metadata = pageMetadata("en", "/about", a.metaTitle, a.metaDescription);

export default function Page() {
  return <AboutPage lang="en" />;
}
