import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const ACCESS_TOKEN_RE = /^[0-9a-f]{64}$/;

// Заказ по личной ссылке (/o/<токен>) — без входа. Отдаём только то, что
// нужно для оплаты и статуса: без истории, героев, фото и контактов.
// Черновики по ссылке не открываются.
export async function getOrderByToken(token: string) {
  if (!ACCESS_TOKEN_RE.test(token)) return null;
  const { data, error } = await createAdminClient()
    .from("orders")
    .select("number, status, price_kzt")
    .eq("access_token", token)
    .neq("status", "draft")
    .maybeSingle();
  if (error) throw error;
  return data;
}
