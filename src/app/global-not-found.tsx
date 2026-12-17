import type { Metadata } from "next";
import Link from "next/link";
import { htmlClass } from "./fonts";
import { t } from "@/content";
import "./globals.css";

// Адрес не совпал ни с одной страницей. Корневых layout два (RU и EN),
// поэтому эта страница собирает <html> сама.

export const metadata: Metadata = {
  title: `${t.notFound.title} — ${t.brand.name}`,
};

export default function GlobalNotFound() {
  return (
    <html lang="ru" className={htmlClass}>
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
