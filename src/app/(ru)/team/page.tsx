import type { Metadata } from "next";
import { texts } from "@/content";
import { pageMetadata } from "@/lib/seo";
import { TeamPage } from "@/components/team-page";

const tm = texts("ru").team;
export const metadata: Metadata = pageMetadata("ru", "/team", tm.metaTitle, tm.metaDescription);

export default function Page() {
  return <TeamPage lang="ru" />;
}
