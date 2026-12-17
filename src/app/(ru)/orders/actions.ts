"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser, requireUser, userCanOrder, userIsAdmin } from "@/lib/auth/session";
import { clientIp, takeRateLimit } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { siteOrigin } from "@/lib/site-origin";
import {
  consentSchema,
  contactsSchema,
  durationSchema,
  fieldErrors,
  heroSchema,
  occasionSchema,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  PHOTOS_MAX,
  PHOTOS_MIN,
  storySchema,
  styleSchema,
  voiceSchema,
  type FieldErrors,
} from "@/lib/orders/schema";
import { LAST_STEP } from "@/lib/orders/steps";
import type { Database } from "@/lib/supabase/database.types";
import { notifyAdmin } from "@/lib/notify/telegram";
import { newOrderMessage } from "@/lib/notify/new-order-message";

type OrderPatch = Database["public"]["Tables"]["orders"]["Update"];

// Правки черновика клиент делает СВОЕЙ сессией — их ограничивает RLS
// (только свои заказы и только в статусе draft). Секретный ключ — для того,
// что идёт через лимиты: создание черновика, ссылка на загрузку фото,
// оформление (смена статуса через transition_order).

export type FormState = {
  errors?: FieldErrors;
  // Код общей ошибки: "save", "locked", "closed", "needHero", "captcha", "rate", "anon",
  // "needPhotos:<JSON-массив имён>", "incomplete:<коды>"
  formError?: string;
  // Введённые значения при ошибке — чтобы форма не стирала их (шаг «Контакты»).
  values?: Record<string, string>;
};

function formObject(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

// Начать заказ. Без сессии — сначала проверка Turnstile и лимит с IP, затем
// тихий анонимный вход (signInAnonymously): email не нужен. Черновик создаёт
// сервер секретным ключом — так его не обойти мимо лимита.
export async function startOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  let user = await getCurrentUser();
  // Заказы закрыты (ORDERS_OPEN) — черновик создаёт только админ.
  if (!userCanOrder(user)) redirect("/orders/new");
  const isAdmin = userIsAdmin(user);
  const ip = await clientIp();

  if (!user) {
    if (!(await verifyTurnstile(String(formData.get("turnstile") ?? ""), ip))) return { formError: "captcha" };
    if (!(await takeRateLimit("session", ip))) return { formError: "rate" };
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data.user) {
      console.error("signInAnonymously failed:", error?.message);
      return { formError: "anon" };
    }
    user = data.user;
  }

  if (!isAdmin && !(await takeRateLimit("draft", ip))) return { formError: "rate" };
  const { data, error } = await createAdminClient().from("orders").insert({ user_id: user.id }).select("id").single();
  if (error) {
    console.error("startOrder insert failed:", error.message);
    return { formError: "save" };
  }
  redirect(`/orders/${data.id}/step/1`);
}

// Обновление полей черновика. Если строка не обновилась — заказ уже не черновик
// (или чужой): RLS просто не даёт его изменить.
async function updateDraft(orderId: string, patch: OrderPatch): Promise<FormState | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("orders").update(patch).eq("id", orderId).select("id");
  if (error) {
    console.error("updateDraft failed:", error.message);
    return { formError: "save" };
  }
  if (!data.length) return { formError: "locked" };
  return null;
}

export async function saveStep(
  orderId: string,
  step: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser(`/orders/${orderId}/step/${step}`);
  const values = formObject(formData);
  let failure: FormState | null = null;

  switch (step) {
    case 1: {
      const r = occasionSchema.safeParse(values);
      if (!r.success) return { errors: fieldErrors(r.error) };
      failure = await updateDraft(orderId, {
        occasion: r.data.occasion,
        occasion_other: r.data.occasion === "other" ? r.data.occasion_other : null,
      });
      break;
    }
    case 2: {
      const r = storySchema.safeParse(values);
      if (!r.success) return { errors: fieldErrors(r.error) };
      failure = await updateDraft(orderId, { story: r.data as Database["public"]["Tables"]["orders"]["Update"]["story"] });
      break;
    }
    case 3: {
      failure = await checkHeroes(orderId);
      break;
    }
    case 4: {
      const r = styleSchema.safeParse(values);
      if (!r.success) return { errors: fieldErrors(r.error) };
      const supabase = await createClient();
      const { data: style } = await supabase.from("styles").select("id").eq("id", r.data.style_id).maybeSingle();
      if (!style) return { errors: { style_id: "choose" } };
      failure = await updateDraft(orderId, { style_id: r.data.style_id });
      break;
    }
    case 5: {
      const r = durationSchema.safeParse(values);
      if (!r.success) return { errors: fieldErrors(r.error) };
      failure = await updateDraft(orderId, { duration_sec: r.data.duration_sec });
      break;
    }
    case 6: {
      const r = voiceSchema.safeParse(values);
      if (!r.success) return { errors: fieldErrors(r.error) };
      failure = await updateDraft(orderId, r.data);
      break;
    }
    case 7: {
      const r = contactsSchema.safeParse(values);
      if (!r.success) {
        const typed = Object.fromEntries(Object.entries(values).filter(([k, v]) => k.startsWith("contact_") && typeof v === "string")) as Record<string, string>;
        return { errors: fieldErrors(r.error), values: typed };
      }
      // Email в форме есть только у анонимного клиента; у вошедшего по email
      // его подставит transition_order при оформлении.
      const { contact_email, ...rest } = r.data;
      failure = await updateDraft(orderId, "contact_email" in values ? { ...rest, contact_email } : rest);
      break;
    }
    case 8: {
      const r = consentSchema.safeParse(values);
      if (!r.success) return { errors: fieldErrors(r.error) };
      failure = await updateDraft(orderId, {
        consent_data_at: new Date().toISOString(),
        consent_showcase: r.data.consent_showcase === "on",
      });
      break;
    }
    default:
      return { formError: "save" };
  }

  if (failure) return failure;
  redirect(step < LAST_STEP ? `/orders/${orderId}/step/${step + 1}` : `/orders/${orderId}/review`);
}

async function checkHeroes(orderId: string): Promise<FormState | null> {
  const supabase = await createClient();
  const { data: heroes, error } = await supabase
    .from("heroes")
    .select("name, hero_photos(id)")
    .eq("order_id", orderId)
    .order("sort")
    .order("created_at");
  if (error) return { formError: "save" };
  if (!heroes.length) return { formError: "needHero" };
  // Все герои без нужного числа фото сразу, а не по одному.
  const short = heroes.filter((h) => h.hero_photos.length < PHOTOS_MIN || h.hero_photos.length > PHOTOS_MAX);
  if (short.length) return { formError: `needPhotos:${JSON.stringify(short.map((h) => h.name))}` };
  return null;
}

// --- Герои ---------------------------------------------------------------

export async function addHero(orderId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser(`/orders/${orderId}/step/3`);
  const r = heroSchema.safeParse(formObject(formData));
  if (!r.success) return { errors: fieldErrors(r.error) };

  const supabase = await createClient();
  const { count } = await supabase.from("heroes").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  const { error } = await supabase.from("heroes").insert({ order_id: orderId, ...r.data, sort: count ?? 0 });
  if (error) {
    console.error("addHero failed:", error.message);
    return { formError: "locked" };
  }
  revalidatePath(`/orders/${orderId}/step/3`);
  return {};
}

export async function updateHero(
  orderId: string,
  heroId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser(`/orders/${orderId}/step/3`);
  const r = heroSchema.safeParse(formObject(formData));
  if (!r.success) return { errors: fieldErrors(r.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("heroes").update(r.data).eq("id", heroId).select("id");
  if (error || !data.length) return { formError: error ? "save" : "locked" };
  revalidatePath(`/orders/${orderId}/step/3`);
  return {};
}

export async function deleteHero(orderId: string, heroId: string) {
  await requireUser(`/orders/${orderId}/step/3`);
  const supabase = await createClient();
  const { data: photos } = await supabase.from("hero_photos").select("storage_path").eq("hero_id", heroId);
  const { data, error } = await supabase.from("heroes").delete().eq("id", heroId).select("id");
  // Файлы удаляем, только если герой действительно удалён (черновик, свой заказ).
  if (!error && data.length && photos?.length) {
    await supabase.storage.from("hero-photos").remove(photos.map((p) => p.storage_path));
  }
  revalidatePath(`/orders/${orderId}/step/3`);
}

// Ссылка на загрузку одного фото. Проверяем заказ (свой черновик), тип, размер,
// число фото у героя и лимит с IP — только потом выдаём одноразовую ссылку
// в папку клиента {user}/{order}/. Размер дополнительно держит сам бакет (10 МБ).
export type PhotoUpload = { path: string; token: string } | { error: "type" | "size" | "limit" | "locked" | "rate" | "save" };

export async function preparePhotoUpload(orderId: string, heroId: string, file: { type: string; size: number }): Promise<PhotoUpload> {
  const user = await requireUser(`/orders/${orderId}/step/3`);
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return { error: "type" };
  if (!(file.size > 0 && file.size <= PHOTO_MAX_BYTES)) return { error: "size" };

  const supabase = await createClient();
  const { data: hero } = await supabase
    .from("heroes")
    .select("id, orders!inner(status), hero_photos(id)")
    .eq("id", heroId)
    .eq("order_id", orderId)
    .maybeSingle();
  if (!hero || hero.orders.status !== "draft") return { error: "locked" };
  if (hero.hero_photos.length >= PHOTOS_MAX) return { error: "limit" };
  if (!userIsAdmin(user) && !(await takeRateLimit("photo", await clientIp()))) return { error: "rate" };

  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
  const path = `${user.id}/${orderId}/${heroId}-${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from("hero-photos").createSignedUploadUrl(path);
  if (error || !data) {
    console.error("createSignedUploadUrl failed:", error?.message);
    return { error: "save" };
  }
  return { path, token: data.token };
}

export async function deletePhoto(orderId: string, photoId: string) {
  await requireUser(`/orders/${orderId}/step/3`);
  const supabase = await createClient();
  const { data, error } = await supabase.from("hero_photos").delete().eq("id", photoId).select("storage_path");
  if (!error && data.length) {
    await supabase.storage.from("hero-photos").remove(data.map((p) => p.storage_path));
  }
  revalidatePath(`/orders/${orderId}/step/3`);
}

// --- Оформление ----------------------------------------------------------

export async function submitOrder(orderId: string): Promise<FormState> {
  const user = await requireUser(`/orders/${orderId}/review`);
  if (!userCanOrder(user)) return { formError: "closed" };

  // Сначала убеждаемся СЕССИЕЙ клиента, что заказ его, — только потом
  // секретный ключ для смены статуса.
  const supabase = await createClient();
  const { data: own } = await supabase.from("orders").select("id, status").eq("id", orderId).maybeSingle();
  if (!own) return { formError: "save" };
  if (own.status !== "draft") redirect(`/orders/${orderId}`);

  const admin = createAdminClient();
  const { data: order, error } = await admin.rpc("transition_order", {
    p_order_id: orderId,
    p_to: "awaiting_payment",
    p_actor: user.id,
  });
  if (error) {
    if (error.message === "order_incomplete") return { formError: `incomplete:${error.details ?? ""}` };
    console.error("submitOrder failed:", error.message);
    return { formError: "save" };
  }

  // Уведомление админу — после ответа клиенту: не задерживает и не ломает оформление.
  const origin = await siteOrigin();
  after(async () => {
    const { data: style } = order.style_id
      ? await admin.from("styles").select("name").eq("id", order.style_id).maybeSingle()
      : { data: null };
    await notifyAdmin(
      newOrderMessage({
        id: order.id,
        number: order.number,
        priceKzt: order.price_kzt,
        durationSec: order.duration_sec,
        styleName: style?.name ?? null,
        contactName: order.contact_name,
        phone: order.contact_phone,
        telegram: order.contact_telegram,
        legacyContact: order.contact_handle,
        origin,
      }),
    );
  });
  redirect(`/orders/${orderId}`);
}
