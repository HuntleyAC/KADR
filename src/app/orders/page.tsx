import Link from "next/link";
import { t } from "@/content";
import { formatKzt, orderNumber } from "@/lib/orders/format";
import { getMyOrders } from "@/lib/orders/queries";

export const instant = false;

export default async function OrdersPage() {
  const { orders } = await getMyOrders();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">{t.orders.listTitle}</h1>
        <Link href="/orders/new" className="rounded-lg bg-foreground px-4 py-2 font-medium text-background">
          {t.home.cta}
        </Link>
      </div>
      {orders.length === 0 ? (
        <p className="text-zinc-500">{t.orders.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {orders.map((o) => (
            <li key={o.id}>
              <Link
                href={`/orders/${o.id}`}
                className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 px-4 py-3 hover:border-zinc-400 dark:border-zinc-800"
              >
                <span className="flex flex-col">
                  <span className="font-medium">
                    {o.status === "draft" ? t.orders.draftTitle : orderNumber(o.number)}
                    {o.occasion ? ` · ${t.orders.occasion[o.occasion]}` : ""}
                  </span>
                  <span className="text-sm text-zinc-500">
                    {t.orders.createdAt} {new Date(o.created_at).toLocaleDateString("ru-RU")}
                    {o.price_kzt !== null ? ` · ${formatKzt(o.price_kzt)}` : ""}
                  </span>
                </span>
                <span className="text-sm">{t.orders.status[o.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
