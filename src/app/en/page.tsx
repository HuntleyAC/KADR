import type { Metadata } from "next";
import { HomePage } from "@/components/home-page";
import { alternates } from "@/lib/i18n";

export const metadata: Metadata = { alternates: alternates("en", "/") };

export default function EnHome() {
  return <HomePage lang="en" />;
}
