import Link from "next/link";
import { contactLine } from "@/lib/orders/contacts";
import { t } from "@/content";
import { requireAdmin } from "@/lib/auth/session";
import { ACTIVE_STATUSES, listOrders, ORDER_STATUSES, parseFilter, type OrderFilter } from "@/lib/admin/queries";
import { formatKzt, orderNumber } from "@/lib/orders/format";

// Страница зависит от сессии: решаем, кого пускать, до показа (без статичной заготовки).
export const instant = false;

export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin">) {
  const user = await requireAdmin();
  const sp = await searchParams;
  const filter = parseFilter(typeof sp.status === "string" ? sp.status : undefined);
  const { orders, byStatus, total } = await listOrders(filter);

  const activeCount = ACTIVE_STATUSES.reduce((n, s) => n + (byStatus.get(s) ?? 0), 0);
  const filters: { value: OrderFilter; label: string; count: number }[] = [
    { value: "active", label: t.admin.list.filters.active, count: activeCount },
    ...ORDER_STATUSES.map((s) => ({ value: s as OrderFilter, label: t.orders.status[s], count: byStatus.get(s) ?? 0 })),
    { value: "all", label: t.admin.list.filters.all, count: total },
  ];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold">{t.admin.list.title}</h1>
        <p className="text-sm text-zinc-500">
          {t.admin.signedInAs} {user.email}
        </p>
      </header>

      <nav className="flex flex-wrap gap-2 text-sm" aria-label={t.admin.list.status}>
        {filters.map((f) => (
          <Link
            key={f.value}
            href={f.value === "active" ? "/admin" : `/admin?status=${f.value}`}
            aria-current={f.value === filter ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${
              f.value === filter ? "border-accent bg-accent text-on-accent" : "border-zinc-300 dark:border-zinc-700"
            }`}
          >
            {f.label} · {f.count}
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <p className="text-zinc-500">{t.admin.list.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-500">
              <tr>
                <th className="py-2 pr-4 font-normal">{t.admin.list.number}</th>
                <th className="py-2 pr-4 font-normal">{t.admin.list.date}</th>
                <th className="py-2 pr-4 font-normal">{t.admin.list.client}</th>
                <th className="py-2 pr-4 font-normal">{t.admin.list.status}</th>
                <th className="py-2 pr-4 font-normal">{t.admin.list.duration}</th>
                <th className="py-2 font-normal">{t.admin.list.amount}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="py-2 pr-4">
                    <Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">
                      {orderNumber(o.number)}
                    </Link>
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">{new Date(o.created_at).toLocaleDateString("ru-RU")}</td>
                  <td className="py-2 pr-4">
                    {contactLine(o) || "—"}
                    {o.contact_email && <span className="block text-zinc-500">{o.contact_email}</span>}
                  </td>
                  <td className="py-2 pr-4">{t.orders.status[o.status]}</td>
                  <td className="py-2 pr-4">{o.duration_sec ? `${o.duration_sec} с` : "—"}</td>
                  <td className="py-2 whitespace-nowrap">{o.price_kzt !== null ? formatKzt(o.price_kzt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
