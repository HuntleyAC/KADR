import type { Metadata } from "next";
import Link from "next/link";
import { Inter, Playfair_Display } from "next/font/google";
import { t } from "@/content";
import "./globals.css";

// Адрес не совпал ни с одной страницей. Корневых layout два (RU и EN),
// поэтому эта страница собирает <html> сама.
const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic"] });
const display = Playfair_Display({ variable: "--font-display-serif", subsets: ["latin", "cyrillic"], weight: ["600"] });

export const metadata: Metadata = {
  title: `${t.notFound.title} — ${t.brand.name}`,
};

export default function GlobalNotFound() {
  return (
    <html lang="ru" className={`dark ${inter.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-4xl">{t.notFound.title}</h1>
        <p className="text-zinc-400">{t.notFound.titleEn}</p>
        <Link href="/" className="btn btn-primary mt-4">
          {t.notFound.home}
        </Link>
      </body>
    </html>
  );
}
