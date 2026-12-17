import type { Metadata } from "next";
import { texts } from "@/content";
import { pageMetadata } from "@/lib/seo";
import { ContactsPage } from "@/components/contacts-page";

const c = texts("en").contacts;
export const metadata: Metadata = pageMetadata("en", "/contacts", c.metaTitle, c.metaDescription);

export default function Page() {
  return <ContactsPage lang="en" />;
}
