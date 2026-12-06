import Link from "next/link";
import { t } from "@/content";
import { getCurrentUser, userIsAdmin } from "@/lib/auth/session";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const admin = userIsAdmin(user);

  return (
    <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
      <Link href="/" className="text-lg font-semibold tracking-tight">
        {t.brand.name}
      </Link>
      <nav className="flex items-center gap-4 text-sm">
        {admin && <Link href="/admin">{t.header.admin}</Link>}
        {user ? (
          <>
            <Link href="/orders">{t.header.myOrders}</Link>
            <span className="hidden text-zinc-500 sm:inline">{user.email}</span>
            <form action="/auth/signout" method="post">
              <button type="submit" className="underline-offset-4 hover:underline">
                {t.header.logout}
              </button>
            </form>
          </>
        ) : (
          <Link href="/login">{t.header.login}</Link>
        )}
      </nav>
    </header>
  );
}

// Пока читается сессия — шапка без кнопок, чтобы страница не прыгала.
export function SiteHeaderFallback() {
  return (
    <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
      <span className="text-lg font-semibold tracking-tight">{t.brand.name}</span>
    </header>
  );
}
