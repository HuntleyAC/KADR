import Link from "next/link";
import { Suspense } from "react";
import { t, texts } from "@/content";
import { localePath, type Lang } from "@/lib/i18n";
import { getCurrentUser, userIsAdmin } from "@/lib/auth/session";
import { LangSwitch } from "@/components/lang-switch";
import { CtaLink } from "@/components/cta-link";

const headerClass = "relative z-40 border-b border-zinc-800 bg-background/80 backdrop-blur";
const brandClass = "flex items-baseline gap-1 font-display text-xl font-semibold tracking-wide";
const linkClass = "hover:text-accent";

// Шапка публичных страниц. Меню, кнопка заказа и язык — статичные;
// ссылки входа зависят от сессии и догружаются отдельно (Suspense), только в RU:
// вход, заказы и админка есть только на русском.
export function SiteHeader({ lang }: { lang: Lang }) {
  const s = texts(lang).site.nav;
  const nav = [
    { href: localePath(lang, "/about"), label: s.about },
    { href: localePath(lang, "/team"), label: s.team },
    { href: localePath(lang, "/news"), label: s.news },
    { href: localePath(lang, "/contacts"), label: s.contacts },
  ];
  const brand = (
    <Link href={localePath(lang, "/")} className={brandClass}>
      {t.brand.name}
      <span aria-hidden className="size-1.5 rounded-full bg-accent" />
    </Link>
  );
  const lang_ = <LangSwitch label={s.switchLang} short={s.switchLangShort} className="rounded-md border border-zinc-700 px-2 py-1 text-xs font-semibold hover:border-accent hover:text-accent" />;
  const order = (
    <CtaLink href="/orders/new" className="btn btn-primary px-4 py-2 text-sm" testId="header-order" goal="cta_order_click">
      {s.order}
    </CtaLink>
  );

  return (
    <header className={headerClass}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
        {brand}

        {/* Компьютер: всё в строку. */}
        <nav aria-label={s.menu} className="hidden items-center gap-5 text-sm lg:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={linkClass}>
              {n.label}
            </Link>
          ))}
          {lang === "ru" && (
            <Suspense fallback={null}>
              <AuthLinks />
            </Suspense>
          )}
          {lang_}
          {order}
        </nav>

        {/* Телефон: кнопка заказа и меню-раскрывашка (без JS). */}
        <div className="flex items-center gap-3 lg:hidden">
          {lang_}
          <details className="group relative">
            <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg border border-zinc-700 [&::-webkit-details-marker]:hidden" aria-label={s.menu}>
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M4 7h16M4 12h16M4 17h16" className="group-open:hidden" />
                <path d="M6 6l12 12M18 6L6 18" className="hidden group-open:block" />
              </svg>
            </summary>
            <nav aria-label={s.menu} className="card absolute right-0 top-12 flex w-64 flex-col gap-1 bg-surface p-3 text-base shadow-xl">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-md px-3 py-2 hover:bg-surface-2 hover:text-accent">
                  {n.label}
                </Link>
              ))}
              {lang === "ru" && (
                <div className="flex flex-col gap-1 border-t border-zinc-800 px-3 pt-2 text-sm [&_a]:py-1.5">
                  <Suspense fallback={null}>
                    <AuthLinks />
                  </Suspense>
                </div>
              )}
              <div className="pt-2">{order}</div>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

async function AuthLinks() {
  const user = await getCurrentUser();
  const admin = userIsAdmin(user);
  // ym-hide-content: вебвизор Метрики не записывает содержимое (email в подсказке).
  // Админка открывается полной загрузкой (<a>, не Link): на её страницах Метрики нет.
  return (
    <span className="ym-hide-content contents">
      {admin && <a href="/admin" className={linkClass}>{t.header.admin}</a>}
      {user && <Link href="/orders" className={linkClass}>{t.header.myOrders}</Link>}
      {user && !user.is_anonymous ? (
        <form action="/auth/signout" method="post" className="contents">
          <button type="submit" className={`text-left ${linkClass}`} title={user.email}>
            {t.header.logout}
          </button>
        </form>
      ) : (
        <Link href="/login" className={linkClass}>{t.header.login}</Link>
      )}
    </span>
  );
}
