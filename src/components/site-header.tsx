import Link from "next/link";
import { t } from "@/content";
import { getCurrentUser, userIsAdmin } from "@/lib/auth/session";

const headerClass = "flex items-center justify-between border-b border-zinc-200 bg-background/80 px-6 py-4 backdrop-blur dark:border-zinc-800";
const brandClass = "flex items-baseline gap-1 font-display text-xl font-semibold tracking-wide";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const admin = userIsAdmin(user);

  return (
    <header className={headerClass}>
      <Link href="/" className={brandClass}>
        {t.brand.name}
        <span aria-hidden className="size-1.5 rounded-full bg-accent" />
      </Link>
      <nav className="flex items-center gap-4 text-sm">
        {admin && <Link href="/admin" className="hover:text-accent">{t.header.admin}</Link>}
        {user?.is_anonymous ? (
          // Заказ без входа: свои заказы видны, «Войти» — по желанию (вход по email).
          <>
            <Link href="/orders" className="hover:text-accent">{t.header.myOrders}</Link>
            <Link href="/login" className="btn btn-secondary px-4 py-1.5 text-sm">{t.header.login}</Link>
          </>
        ) : user ? (
          <>
            <Link href="/orders" className="hover:text-accent">{t.header.myOrders}</Link>
            <span className="hidden text-zinc-500 sm:inline">{user.email}</span>
            <form action="/auth/signout" method="post">
              <button type="submit" className="underline-offset-4 hover:underline">
                {t.header.logout}
              </button>
            </form>
          </>
        ) : (
          <Link href="/login" className="btn btn-secondary px-4 py-1.5 text-sm">{t.header.login}</Link>
        )}
      </nav>
    </header>
  );
}

// Пока читается сессия — шапка без кнопок, чтобы страница не прыгала.
export function SiteHeaderFallback() {
  return (
    <header className={headerClass}>
      <span className={brandClass}>
        {t.brand.name}
        <span aria-hidden className="size-1.5 rounded-full bg-accent" />
      </span>
    </header>
  );
}
