"use client";

import { usePathname } from "next/navigation";
import { switchLangPath } from "@/lib/i18n";

// Переключатель RU/EN: та же страница на другом языке (или главная, если перевода нет).
// Обычная ссылка, а не Link: у языков разные корневые layout — страница грузится заново.
export function LangSwitch({ label, short, className = "" }: { label: string; short: string; className?: string }) {
  const pathname = usePathname();
  return (
    <a href={switchLangPath(pathname)} hrefLang={short.toLowerCase()} aria-label={label} title={label} className={className} data-testid="lang-switch">
      {short}
    </a>
  );
}
