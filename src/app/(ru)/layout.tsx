import { htmlClass } from "../fonts";
import { rootMetadata } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { MetrikaSlot } from "@/components/metrika-slot";
import "../globals.css";

export const metadata = rootMetadata("ru");

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={htmlClass}>
      <body className="min-h-full flex flex-col">
        <SiteHeader lang="ru" />
        {children}
        <SiteFooter lang="ru" />
        <MetrikaSlot />
      </body>
    </html>
  );
}
