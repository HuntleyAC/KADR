import Link from "next/link";
import { t } from "@/content";

// Меню админки. Доступ проверяют proxy (404 не-админу) и requireAdmin() на каждой странице.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    // admin-area — сдержанный вид админки (globals.css): без зерна, заголовки без засечек.
    <div className="admin-area flex flex-1 flex-col">
      <nav className="flex gap-6 border-b border-zinc-200 px-6 py-3 text-sm dark:border-zinc-800">
        <Link href="/admin" className="underline-offset-4 hover:underline">{t.admin.nav.orders}</Link>
        <Link href="/admin/settings" className="underline-offset-4 hover:underline">{t.admin.nav.settings}</Link>
        <Link href="/admin/waitlist" className="underline-offset-4 hover:underline">{t.admin.nav.waitlist}</Link>
      </nav>
      {children}
    </div>
  );
}
