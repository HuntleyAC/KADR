import Link from "next/link";
import { t } from "@/content";
import { getMyOrders } from "@/lib/orders/queries";
import { getCurrentUser, userCanOrder } from "@/lib/auth/session";
import { Waitlist } from "@/components/waitlist";
import { StartOrderAuto, StartOrderButton } from "./start-order";

export const instant = false;

export default async function NewOrderPage() {
  // Входить не нужно: гостю сервер тихо создаст анонимную сессию.
  const user = await getCurrentUser();
  // Заказы закрыты (ORDERS_OPEN) — лист ожидания, админу — мастер.
  if (!userCanOrder(user)) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-6 py-10">
        <Waitlist defaultEmail={user?.email || undefined} />
      </main>
    );
  }
  // Гость: проверка Turnstile и сразу первый шаг мастера.
  if (!user) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-6 py-10">
        <StartOrderAuto siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? ""} />
      </main>
    );
  }
  const { orders } = await getMyOrders();
  const drafts = orders.filter((o) => o.status === "draft");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold">{t.orders.newTitle}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">{t.orders.newLead}</p>
      </header>
      {/* Черновик создаётся только по нажатию (POST), а не при открытии страницы. */}
      <StartOrderButton />
      {drafts.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{t.orders.drafts}</h2>
          <ul className="flex flex-col gap-2">
            {drafts.map((d) => (
              <li key={d.id} className="card flex items-center justify-between px-4 py-3">
                <span>
                  {t.orders.draftTitle} · {d.occasion ? t.orders.occasion[d.occasion] : "—"}
                  <span className="ml-2 text-sm text-zinc-500">{new Date(d.created_at).toLocaleDateString("ru-RU")}</span>
                </span>
                <Link href={`/orders/${d.id}`} className="font-medium underline-offset-4 hover:underline">
                  {t.orders.continue}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
