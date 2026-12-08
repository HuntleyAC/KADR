import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, userIsAdmin } from "@/lib/auth/session";
import { getHeroesWithPhotos } from "@/lib/orders/queries";
import { readSettings } from "./settings";
import { currentPrompt, getSpend, readPromptSnapshot, samePrompt } from "@/lib/claude/engine";
import type { Database } from "@/lib/supabase/database.types";
import { signedUrls } from "@/lib/higgsfield/generations";

// Чтение для админки — секретным ключом, но только после requireAdmin():
// каждая функция проверяет админа сама, чтобы её нельзя было вызвать «мимо».

export type OrderStatus = Database["public"]["Enums"]["order_status"];
export const ORDER_STATUSES: OrderStatus[] = ["draft", "awaiting_payment", "paid", "scripting", "in_production", "delivered", "cancelled"];
// «В работе» — фильтр по умолчанию: всё, что ждёт действий админа.
export const ACTIVE_STATUSES: OrderStatus[] = ["awaiting_payment", "paid", "scripting", "in_production"];
export type OrderFilter = OrderStatus | "active" | "all";

export function parseFilter(raw: string | undefined): OrderFilter {
  if (raw === "all" || raw === "active") return raw;
  return ORDER_STATUSES.includes(raw as OrderStatus) ? (raw as OrderStatus) : "active";
}

export async function listOrders(filter: OrderFilter) {
  await requireAdmin();
  const admin = createAdminClient();
  let q = admin
    .from("orders")
    .select("id, number, status, occasion, duration_sec, price_kzt, contact_email, contact_messenger, contact_handle, contact_name, contact_phone, contact_telegram, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  if (filter === "active") q = q.in("status", ACTIVE_STATUSES);
  else if (filter !== "all") q = q.eq("status", filter);
  const [{ data, error }, counts] = await Promise.all([q, admin.from("orders").select("status")]);
  if (error) throw error;
  if (counts.error) throw counts.error;
  const byStatus = new Map<OrderStatus, number>();
  for (const r of counts.data) byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);
  return { orders: data, byStatus, total: counts.data.length };
}

export async function getOrderForAdmin(orderId: string) {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: order, error } = await admin.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error) throw error;
  if (!order) return null;

  const [heroes, style, events, payments, owner, messages, scenes, spend, rate, snapshot, current, gens] = await Promise.all([
    getHeroesWithPhotos(orderId, admin),
    order.style_id ? admin.from("styles").select("name").eq("id", order.style_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("order_events").select("id, from_status, to_status, actor_id, comment, created_at").eq("order_id", orderId).order("created_at"),
    admin.from("payments").select("id, amount_kzt, comment, created_at").eq("order_id", orderId).order("created_at"),
    admin.auth.admin.getUserById(order.user_id),
    // В чате показываем только то, что писали люди и Claude (не служебные результаты инструментов).
    admin.from("ai_messages").select("id, role, display_text, created_at").eq("order_id", orderId).not("display_text", "is", null).order("id"),
    admin
      .from("scenes")
      .select("number, description, prompt, voiceover_text, overlay_text, hero_ids, updated_by, updated_at")
      .eq("order_id", orderId)
      .order("number"),
    getSpend(admin, orderId),
    admin.from("settings").select("value").eq("key", "usd_kzt_rate").maybeSingle(),
    readPromptSnapshot(admin, orderId),
    currentPrompt(admin, orderId),
    admin
      .from("generations")
      .select("id, scene_number, kind, batch_id, model, prompt, status, estimate_usd, cost_usd, file_path, error, selected, source_id, created_at")
      .eq("order_id", orderId)
      .neq("status", "rejected")
      .order("scene_number")
      .order("created_at"),
  ]);
  if (gens.error) throw gens.error;
  // Файлы генераций — в закрытом хранилище: ссылки на час.
  const urls = await signedUrls(admin, gens.data.flatMap((g) => (g.file_path ? [g.file_path] : [])));

  // Кто сделал запись в журнале: админ определяется по его аккаунту (ADMIN_EMAILS),
  // а не по тому, чей это заказ, — у тестового заказа админ и клиент совпадают.
  const actorIds = [...new Set((events.data ?? []).flatMap((e) => (e.actor_id ? [e.actor_id] : [])))];
  const actors = await Promise.all(actorIds.map((id) => admin.auth.admin.getUserById(id)));
  const adminActors = new Set(actorIds.filter((_, i) => userIsAdmin(actors[i].data.user)));

  return {
    order,
    heroes,
    styleName: style.data?.name ?? null,
    events: (events.data ?? []).map((e) => ({ ...e, byAdmin: e.actor_id !== null && adminActors.has(e.actor_id) })),
    payments: payments.data ?? [],
    // Email для входа: у черновика contact_email ещё не записан.
    clientEmail: order.contact_email ?? owner.data.user?.email ?? "",
    messages: messages.data ?? [],
    scenes: scenes.data ?? [],
    spend,
    usdKztRate: typeof rate.data?.value === "number" ? rate.data.value : null,
    // Снимок промпта заказа и отличается ли он от текущих Справочников.
    generations: gens.data.map((g) => ({ ...g, url: g.file_path ? (urls.get(g.file_path) ?? null) : null })),
    prompt: { snapshotAt: snapshot?.at ?? null, differs: Boolean(snapshot && current && !samePrompt(snapshot, current)) },
  };
}

export async function getAdminSettings() {
  await requireAdmin();
  const admin = createAdminClient();
  const [settings, styles, prices] = await Promise.all([
    admin.from("settings").select("key, value"),
    admin.from("styles").select("id, name, description, prompt_template, is_active, sort").order("sort").order("created_at"),
    admin.from("prices").select("duration_sec, price_kzt").order("duration_sec"),
  ]);
  if (settings.error) throw settings.error;
  if (styles.error) throw styles.error;
  if (prices.error) throw prices.error;
  return { settings: readSettings(settings.data), styles: styles.data, prices: prices.data };
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export async function getWaitlist() {
  await requireAdmin();
  const admin = createAdminClient();
  const weekAgo = new Date(Date.now() - WEEK_MS).toISOString();
  const [list, week] = await Promise.all([
    admin.from("waitlist").select("email, created_at", { count: "exact" }).order("created_at", { ascending: false }),
    admin.from("waitlist").select("id", { count: "exact", head: true }).gte("created_at", weekAgo),
  ]);
  if (list.error) throw list.error;
  if (week.error) throw week.error;
  return { entries: list.data, total: list.count ?? list.data.length, lastWeek: week.count ?? 0 };
}
