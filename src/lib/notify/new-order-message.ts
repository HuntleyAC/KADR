// Текст уведомления админу о новом заказе: номер, параметры, имя и контакт
// клиента (чтобы сразу написать про оплату) и ссылка на карточку в админке.
// Истории, героев и фото Telegram не получает — их админ смотрит по ссылке.
import { formatKzt, orderNumber } from "@/lib/orders/format";

export function newOrderMessage(o: {
  id: string;
  number: number;
  priceKzt: number | null;
  durationSec: number | null;
  styleName: string | null;
  contactName?: string | null;
  phone?: string | null;
  telegram?: string | null;
  // Старые заказы: «ник или телефон» из прежнего поля.
  legacyContact?: string | null;
  origin: string;
}): string {
  const details = [
    o.priceKzt !== null ? formatKzt(o.priceKzt) : null,
    o.durationSec !== null ? `${o.durationSec} сек` : null,
    o.styleName,
  ].filter(Boolean);
  const reach = [o.phone, o.telegram].filter(Boolean);
  if (!reach.length && o.legacyContact) reach.push(o.legacyContact);
  const client = [o.contactName, ...reach].filter(Boolean).join(" · ");
  return [
    `Новый заказ ${orderNumber(o.number)}`,
    details.join(" · "),
    client ? `Клиент: ${client}` : null,
    "Ждёт оплаты — отправьте клиенту реквизиты.",
    `${o.origin.replace(/\/$/, "")}/admin/orders/${o.id}`,
  ]
    .filter(Boolean)
    .join("\n");
}
