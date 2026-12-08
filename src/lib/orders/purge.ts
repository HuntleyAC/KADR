import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const STALE_DRAFT_DAYS = 7;

// Ежедневная очистка (cron /api/cron/purge):
//   1. Черновики анонимных клиентов без телефона и Telegram старше 7 дней —
//      вместе со всеми файлами в папке заказа (и недозагруженными тоже).
//   2. Анонимные пользователи без заказов старше 7 дней.
//   3. Записи лимитов старше суток.
export async function purgeStaleAnonymous(days = STALE_DRAFT_DAYS) {
  const admin = createAdminClient();
  const result = { orders: 0, files: 0, users: 0 };

  const drafts = await admin.rpc("stale_anonymous_drafts", { p_days: days });
  if (drafts.error) throw drafts.error;
  for (const d of drafts.data) {
    const folder = `${d.user_id}/${d.order_id}`;
    const list = await admin.storage.from("hero-photos").list(folder, { limit: 1000 });
    if (list.error) throw list.error;
    const paths = list.data.map((f) => `${folder}/${f.name}`);
    if (paths.length) {
      const removed = await admin.storage.from("hero-photos").remove(paths);
      if (removed.error) throw removed.error;
      result.files += paths.length;
    }
    // Ещё раз проверяем статус: клиент мог оформить заказ, пока шла очистка.
    const del = await admin.from("orders").delete().eq("id", d.order_id).eq("status", "draft").select("id");
    if (del.error) throw del.error;
    result.orders += del.data.length;
  }

  const users = await admin.rpc("stale_anonymous_users", { p_days: days });
  if (users.error) throw users.error;
  for (const u of users.data) {
    const { error } = await admin.auth.admin.deleteUser(u.user_id);
    if (error) console.error("purge: deleteUser failed:", error.message);
    else result.users += 1;
  }

  const day = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const hits = await admin.from("rate_limit_hits").delete().lt("created_at", day);
  if (hits.error) throw hits.error;

  return result;
}
