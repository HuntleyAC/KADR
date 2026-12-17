import type { Metadata } from "next";
import { texts } from "@/content";
import { pageMetadata } from "@/lib/seo";
import { TeamPage } from "@/components/team-page";

const tm = texts("en").team;
export const metadata: Metadata = pageMetadata("en", "/team", tm.metaTitle, tm.metaDescription);

export default function Page() {
  return <TeamPage lang="en" />;
}
