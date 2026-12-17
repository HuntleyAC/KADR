import type { Metadata } from "next";
import { texts } from "@/content";
import { pageMetadata } from "@/lib/seo";
import { ContactsPage } from "@/components/contacts-page";

const c = texts("ru").contacts;
export const metadata: Metadata = pageMetadata("ru", "/contacts", c.metaTitle, c.metaDescription);

export default function Page() {
  return <ContactsPage lang="ru" />;
}
