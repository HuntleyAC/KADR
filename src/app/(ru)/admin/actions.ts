"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { fieldErrors, type FieldErrors } from "@/lib/orders/schema";
import { kaspiSchema, paramsSchema, pricesSchema, styleSchema, systemPromptSchema } from "@/lib/admin/settings";
import type { Json } from "@/lib/supabase/database.types";
import { deleteOrderPhotos } from "@/lib/admin/photos";
import { z } from "zod";
import { CHAT_STATUSES, currentPrompt, getSpend } from "@/lib/claude/engine";
import { t } from "@/content";
import { sceneCount } from "@/lib/claude/request";
import * as gen from "@/lib/higgsfield/generations";
import { webhookBase } from "@/lib/higgsfield/webhook-base";

// ВСЕ действия админки начинаются с `const user = await requireAdmin();` —
// до любого обращения к базе секретным ключом. Это проверяет тест
// src/app/(ru)/admin/actions.guard.test.ts.

export type AdminFormState = {
  errors?: FieldErrors;
  // Коды: "save", "transition_not_allowed", "payment_required", "invalid_amount", "photos_left"
  formError?: string;
  saved?: boolean;
};

const values = (fd: FormData) => Object.fromEntries(fd.entries());

const DB_ERRORS = ["transition_not_allowed", "payment_required", "invalid_amount", "order_not_found"];
function dbError(message: string): AdminFormState {
  if (DB_ERRORS.includes(message)) return { formError: message };
  console.error("admin action failed:", message);
  return { formError: "save" };
}

// --- Заказ ------------------------------------------------------------------

export async function confirmPayment(orderId: string, _prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const user = await requireAdmin();
  const amount = Number(fd.get("amount_kzt"));
  if (!Number.isInteger(amount) || amount <= 0) return { errors: { amount_kzt: "invalid" } };
  const comment = String(fd.get("comment") ?? "").trim().slice(0, 500);

  const { error } = await createAdminClient().rpc("confirm_payment", {
    p_order_id: orderId,
    p_amount_kzt: amount,
    p_actor: user.id,
    p_comment: comment || undefined,
  });
  if (error) return dbError(error.message);
  revalidatePath(`/admin/orders/${orderId}`);
  return { saved: true };
}

// Следующий шаг работы: paid → scripting → in_production.
// «Готов» (delivered) — только загрузкой финального ролика (фаза 6).
const NEXT_STEP: Partial<Record<string, "scripting" | "in_production">> = {
  paid: "scripting",
  scripting: "in_production",
};

export async function advanceOrder(orderId: string, from: string): Promise<AdminFormState> {
  const user = await requireAdmin();
  const to = NEXT_STEP[from];
  if (!to) return { formError: "transition_not_allowed" };
  const admin = createAdminClient();
  // Статус мог смениться в другой вкладке — переход разрешаем только из того, что видел админ.
  const { data: current } = await admin.from("orders").select("status").eq("id", orderId).maybeSingle();
  if (current?.status !== from) return { formError: "transition_not_allowed" };

  const { error } = await admin.rpc("transition_order", {
    p_order_id: orderId,
    p_to: to,
    p_actor: user.id,
  });
  if (error) return dbError(error.message);
  revalidatePath(`/admin/orders/${orderId}`);
  return { saved: true };
}

export async function cancelOrder(orderId: string, _prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const user = await requireAdmin();
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 500);
  if (!reason) return { errors: { reason: "required" } };

  const { error } = await createAdminClient().rpc("transition_order", {
    p_order_id: orderId,
    p_to: "cancelled",
    p_actor: user.id,
    p_comment: reason,
  });
  if (error) return dbError(error.message);
  // Фото и файлы генераций отменённого заказа больше не нужны — удаляем сразу.
  const photos = await deleteOrderPhotos(orderId);
  await gen.deleteGenerationFiles(createAdminClient(), orderId, { keepSelected: false }).catch((e) => console.error("cancel: generation files:", e));
  revalidatePath(`/admin/orders/${orderId}`);
  return photos.left ? { formError: "photos_left" } : { saved: true };
}

// Повторить удаление фото, если при отмене хранилище не ответило.
export async function retryDeletePhotos(orderId: string): Promise<AdminFormState> {
  await requireAdmin();
  const { data } = await createAdminClient().from("orders").select("status").eq("id", orderId).maybeSingle();
  if (data?.status !== "cancelled") return { formError: "transition_not_allowed" };
  const photos = await deleteOrderPhotos(orderId);
  revalidatePath(`/admin/orders/${orderId}`);
  return photos.left ? { formError: "photos_left" } : { saved: true };
}

// --- Справочники ------------------------------------------------------------

// value в settings — NOT NULL, а API превращает JSON null в SQL NULL.
// Поэтому «не задано» храним пустой строкой: readSettings() читает её как null.
async function saveSettingRows(rows: { key: string; value: Json }[]): Promise<AdminFormState> {
  const clean = rows.map((r) => ({ key: r.key, value: r.value ?? "" }));
  const { error } = await createAdminClient().from("settings").upsert(clean, { onConflict: "key" });
  if (error) return dbError(error.message);
  revalidatePath("/admin/settings");
  return { saved: true };
}

export async function saveKaspi(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const r = kaspiSchema.safeParse(values(fd));
  if (!r.success) return { errors: fieldErrors(r.error) };
  return saveSettingRows([{ key: "kaspi", value: r.data }]);
}

export async function saveParams(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const r = paramsSchema.safeParse(values(fd));
  if (!r.success) return { errors: fieldErrors(r.error) };
  return saveSettingRows(Object.entries(r.data).map(([key, value]) => ({ key, value })));
}

export async function saveSystemPrompt(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const r = systemPromptSchema.safeParse(values(fd));
  if (!r.success) return { errors: fieldErrors(r.error) };
  return saveSettingRows([{ key: "claude_system_prompt", value: r.data.claude_system_prompt }]);
}

export async function savePrices(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const r = pricesSchema.safeParse(values(fd));
  if (!r.success) return { errors: fieldErrors(r.error) };
  const { error } = await createAdminClient()
    .from("prices")
    .upsert([
      { duration_sec: 30, price_kzt: r.data.price_30 },
      { duration_sec: 60, price_kzt: r.data.price_60 },
      { duration_sec: 120, price_kzt: r.data.price_120 },
    ]);
  if (error) return dbError(error.message);
  revalidatePath("/admin/settings");
  revalidatePath("/");
  return { saved: true };
}

// styleId = null — новый стиль. Удаления нет: на стиль ссылаются заказы, его можно выключить.
export async function saveStyle(styleId: string | null, _prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const r = styleSchema.safeParse(values(fd));
  if (!r.success) return { errors: fieldErrors(r.error) };
  const admin = createAdminClient();
  const { error } = styleId
    ? await admin.from("styles").update(r.data).eq("id", styleId)
    : await admin.from("styles").insert(r.data);
  if (error) return dbError(error.message);
  revalidatePath("/admin/settings");
  return { saved: true };
}

// --- Сцены и расходы (фаза 4) ------------------------------------------------

const sceneSchema = z.object({
  description: z.string().trim().max(4000, { error: "invalid" }),
  prompt: z.string().trim().max(8000, { error: "invalid" }),
  voiceover_text: z.string().trim().max(2000, { error: "invalid" }),
  overlay_text: z.string().trim().max(500, { error: "invalid" }),
});

// Ручная правка сцены. Claude увидит её в следующем сообщении (снимок сцен).
export async function saveScene(orderId: string, number: number, _prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const r = sceneSchema.safeParse(values(fd));
  if (!r.success) return { errors: fieldErrors(r.error) };

  const admin = createAdminClient();
  const { data: order } = await admin.from("orders").select("status, duration_sec").eq("id", orderId).maybeSingle();
  if (!order || !(CHAT_STATUSES as readonly string[]).includes(order.status)) return { formError: "transition_not_allowed" };
  if (!Number.isInteger(number) || number < 1 || number > sceneCount(order.duration_sec)) return { formError: "save" };

  // Герои — только из этого заказа.
  const { data: heroes } = await admin.from("heroes").select("id").eq("order_id", orderId);
  const allowed = new Set((heroes ?? []).map((h) => h.id));
  const heroIds = fd.getAll("hero_ids").map(String).filter((id) => allowed.has(id));

  const { error } = await admin
    .from("scenes")
    .upsert({ order_id: orderId, number, ...r.data, hero_ids: heroIds, updated_by: "admin" }, { onConflict: "order_id,number" });
  if (error) return dbError(error.message);
  revalidatePath(`/admin/orders/${orderId}`);
  return { saved: true };
}

// «Продолжить сверх лимита»: +базовый лимит, запись в журнал заказа.
export async function raiseSpendLimit(orderId: string): Promise<AdminFormState> {
  const user = await requireAdmin();
  const admin = createAdminClient();
  const spend = await getSpend(admin, orderId);
  const base = spend.limitUsd - spend.extraUsd;
  const { error } = await admin.rpc("raise_spend_limit", {
    p_order_id: orderId,
    p_extra_usd: base,
    p_actor: user.id,
    p_comment: `Продолжить сверх лимита: лимит $${spend.limitUsd} → $${spend.limitUsd + base} (потрачено $${spend.totalUsd.toFixed(2)})`,
  });
  if (error) return dbError(error.message);
  revalidatePath(`/admin/orders/${orderId}`);
  return { saved: true };
}

// «Обновить промпт до текущего»: снимок промпта заказа ← текущие Справочники.
// Под блокировкой чата — чтобы не поменять промпт посреди ответа Claude.
export async function refreshPrompt(orderId: string): Promise<AdminFormState> {
  const user = await requireAdmin();
  const admin = createAdminClient();
  const { data: order } = await admin.from("orders").select("status").eq("id", orderId).maybeSingle();
  if (!order) return { formError: "order_not_found" };
  if (!(CHAT_STATUSES as readonly string[]).includes(order.status)) return { formError: "chat_status" };

  const { data: locked, error: lockError } = await admin.rpc("acquire_chat_lock", { p_order_id: orderId, p_seconds: 60 });
  if (lockError) return dbError(lockError.message);
  if (!locked) return { formError: "chat_busy" };
  try {
    const prompt = await currentPrompt(admin, orderId);
    if (!prompt) return { formError: "order_not_found" };
    const { error } = await admin.rpc("refresh_prompt_snapshot", {
      p_order_id: orderId,
      p_system_prompt: prompt.systemPrompt,
      p_style_name: prompt.styleName ?? "",
      p_style_template: prompt.styleTemplate,
      p_actor: user.id,
      p_comment: t.admin.prompt.journal,
    });
    if (error) return dbError(error.message);
  } finally {
    await admin.rpc("release_chat_lock", { p_order_id: orderId });
  }
  revalidatePath(`/admin/orders/${orderId}`);
  return { saved: true };
}

// --- Генерации Higgsfield (фаза 5) ---------------------------------------------
// Claude только предлагает; деньги тратятся после кнопки «Сгенерировать» здесь.

function generationResult(orderId: string, r: gen.ActionResult): AdminFormState {
  revalidatePath(`/admin/orders/${orderId}`);
  if (r.ok) return { saved: true };
  return { formError: `generation_${r.error}` };
}

async function generationCall(orderId: string, run: (admin: ReturnType<typeof createAdminClient>, base: string | null) => Promise<gen.ActionResult>) {
  try {
    return generationResult(orderId, await run(createAdminClient(), webhookBase(await headers())));
  } catch (e) {
    return dbError(e instanceof Error ? e.message : String(e));
  }
}

export async function confirmGeneration(orderId: string, batchId: string): Promise<AdminFormState> {
  await requireAdmin();
  return generationCall(orderId, (admin, base) => gen.confirmBatch(admin, orderId, batchId, base));
}

export async function rejectGeneration(orderId: string, batchId: string): Promise<AdminFormState> {
  await requireAdmin();
  return generationCall(orderId, (admin) => gen.rejectBatch(admin, orderId, batchId));
}

export async function retryGeneration(orderId: string, id: string): Promise<AdminFormState> {
  await requireAdmin();
  return generationCall(orderId, (admin, base) => gen.retryGeneration(admin, orderId, id, base));
}

export async function selectGeneration(orderId: string, id: string): Promise<AdminFormState> {
  await requireAdmin();
  return generationCall(orderId, (admin) => gen.selectGeneration(admin, orderId, id));
}
