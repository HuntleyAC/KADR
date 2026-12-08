import { t } from "@/content";
import type { Database } from "@/lib/supabase/database.types";

type Order = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  "contact_name" | "contact_phone" | "contact_telegram" | "contact_messenger" | "contact_handle"
>;

// Контакты строкой: «Асель · +77011234567 · @asel». Для старых заказов —
// прежнее поле «мессенджер: ник».
export function contactLine(o: Order): string {
  const parts = [o.contact_name, o.contact_phone, o.contact_telegram].filter(Boolean) as string[];
  if (!o.contact_phone && !o.contact_telegram && o.contact_messenger && o.contact_handle) {
    parts.push(`${t.orders.messenger[o.contact_messenger]}: ${o.contact_handle}`);
  }
  return parts.join(" · ");
}
