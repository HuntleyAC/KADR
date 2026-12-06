// Флаг ORDERS_OPEN: открыты ли заказы для клиентов. По умолчанию — закрыты:
// оформить заказ может только админ, остальным — «скоро откроется» и лист ожидания.
// Отдельный модуль без Next.js — чтобы его можно было тестировать.

export function parseOrdersOpen(raw: string | undefined): boolean {
  const v = (raw ?? "").trim().replace(/^["']+|["']+$/g, "").trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

export function ordersOpen(): boolean {
  return parseOrdersOpen(process.env.ORDERS_OPEN);
}
