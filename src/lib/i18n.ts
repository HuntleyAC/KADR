// Языки сайта: русский — по корню (/about), английский — с префиксом /en (/en/about).
// Английская версия есть только у публичных страниц; мастер заказа, заказы,
// вход и админка — только на русском.

export const LANGS = ["ru", "en"] as const;
export type Lang = (typeof LANGS)[number];

// Публичные страницы, у которых есть версия на обоих языках (путь без /en).
const BILINGUAL = [/^\/$/, /^\/about$/, /^\/team$/, /^\/contacts$/, /^\/news$/, /^\/news\/[a-z0-9-]+$/, /^\/l\/[a-z0-9-]+$/];

// Путь страницы на нужном языке: localePath("en", "/about") → "/en/about".
export function localePath(lang: Lang, path: string): string {
  if (lang === "ru") return path;
  return path === "/" ? "/en" : `/en${path}`;
}

// Язык и путь без префикса: "/en/about" → { lang: "en", path: "/about" }.
export function splitLang(pathname: string): { lang: Lang; path: string } {
  if (pathname === "/en" || pathname === "/en/") return { lang: "en", path: "/" };
  if (pathname.startsWith("/en/")) return { lang: "en", path: pathname.slice(3) };
  return { lang: "ru", path: pathname || "/" };
}

// Куда ведёт переключатель языка: та же страница на другом языке,
// а если у страницы нет перевода (мастер, заказы) — главная другого языка.
export function switchLangPath(pathname: string): string {
  const { lang, path } = splitLang(pathname);
  const target: Lang = lang === "ru" ? "en" : "ru";
  const clean = path.length > 1 ? path.replace(/\/$/, "") : path;
  return BILINGUAL.some((re) => re.test(clean)) ? localePath(target, clean) : localePath(target, "/");
}

// alternates для metadata: canonical и hreflang обеих версий страницы.
export function alternates(lang: Lang, path: string) {
  return {
    canonical: localePath(lang, path),
    languages: {
      ru: localePath("ru", path),
      en: localePath("en", path),
      "x-default": localePath("ru", path),
    },
  };
}
