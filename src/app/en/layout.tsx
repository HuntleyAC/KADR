import { htmlClass } from "../fonts";
import { rootMetadata } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { MetrikaSlot } from "@/components/metrika-slot";
import "../globals.css";

// Английская версия публичных страниц: свой корневой layout ради <html lang="en">.
export const metadata = rootMetadata("en");

export default function EnRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={htmlClass}>
      <body className="min-h-full flex flex-col">
        <SiteHeader lang="en" />
        {children}
        <SiteFooter lang="en" />
        <MetrikaSlot />
      </body>
    </html>
  );
}
