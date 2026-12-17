import type { Metadata } from "next";
import { HomePage } from "@/components/home-page";
import { alternates } from "@/lib/i18n";

export const metadata: Metadata = { alternates: alternates("ru", "/") };

export default function Home() {
  return <HomePage lang="ru" />;
}
