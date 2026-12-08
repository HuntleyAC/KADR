import "server-only";
import { headers } from "next/headers";

// Адрес сайта для ссылок (личная ссылка на заказ, ссылка в Telegram).
export async function siteOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin.replace(/\/$/, "");
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}
