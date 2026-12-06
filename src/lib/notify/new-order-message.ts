// Текст уведомления админу о новом заказе. Без персональных данных клиента
// (имён, истории, контактов): их Telegram не получает — админ открывает ссылку.
import { formatKzt, orderNumber } from "@/lib/orders/format";

export function newOrderMessage(o: {
  id: string;
  number: number;
  priceKzt: number | null;
  durationSec: number | null;
  styleName: string | null;
  origin: string;
}): string {
  const details = [
    o.priceKzt !== null ? formatKzt(o.priceKzt) : null,
    o.durationSec !== null ? `${o.durationSec} сек` : null,
    o.styleName,
  ].filter(Boolean);
  return [
    `Новый заказ ${orderNumber(o.number)}`,
    details.join(" · "),
    "Ждёт оплаты — отправьте клиенту реквизиты.",
    `${o.origin.replace(/\/$/, "")}/admin/orders/${o.id}`,
  ]
    .filter(Boolean)
    .join("\n");
}
