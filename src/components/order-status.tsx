import { t } from "@/content";
import { formatKzt, orderNumber } from "@/lib/orders/format";
import type { getPublicSettings } from "@/lib/orders/queries";
import type { Database } from "@/lib/supabase/database.types";

type Order = Pick<Database["public"]["Tables"]["orders"]["Row"], "number" | "status" | "price_kzt">;
type Settings = Awaited<ReturnType<typeof getPublicSettings>>;

// Заголовок заказа, сумма и что делать дальше (реквизиты Kaspi, «в работе», «отменён»).
// Общий для страницы заказа клиента и страницы по личной ссылке.
export function OrderStatus({ order, settings }: { order: Order; settings: Settings }) {
  const number = orderNumber(order.number);
  const hasKaspi = Boolean(settings.kaspi.recipient && settings.kaspi.phone);
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{t.order.title(number)}</h1>
        <p>
          <span className="text-zinc-500">{t.order.status}: </span>
          <span className="font-medium" data-testid="order-status">{t.orders.status[order.status]}</span>
        </p>
        {order.price_kzt !== null && (
          <p className="text-2xl font-semibold">
            {t.order.amount}: <span data-testid="order-amount">{formatKzt(order.price_kzt)}</span>
          </p>
        )}
      </header>

      {order.status === "awaiting_payment" && order.price_kzt !== null && (
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="text-xl font-semibold">{t.order.payTitle}</h2>
          <p>{t.order.payLead(formatKzt(order.price_kzt), number)}</p>
          {hasKaspi ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1" data-testid="kaspi-details">
              <dt className="text-zinc-500">{t.order.recipient}</dt>
              <dd className="font-medium">{settings.kaspi.recipient}</dd>
              <dt className="text-zinc-500">{t.order.phone}</dt>
              <dd className="font-medium">{settings.kaspi.phone}</dd>
              {settings.kaspi.note && <dd className="col-span-2 text-sm text-zinc-500">{settings.kaspi.note}</dd>}
            </dl>
          ) : (
            <p className="font-medium" data-testid="kaspi-pending">{t.order.payPending}</p>
          )}
          {settings.turnaround && <p className="text-sm text-zinc-500">{t.order.turnaround(settings.turnaround)}</p>}
        </section>
      )}

      {["paid", "scripting", "in_production"].includes(order.status) && (
        <p className="rounded-lg bg-zinc-100 px-4 py-3 dark:bg-zinc-900" data-testid="order-note">
          {settings.turnaround ? t.order.inWork(settings.turnaround) : t.order.inWorkNoTerm}
        </p>
      )}
      {order.status === "cancelled" && (
        <p className="rounded-lg bg-zinc-100 px-4 py-3 dark:bg-zinc-900" data-testid="order-note">{t.order.cancelled}</p>
      )}
    </>
  );
}
