"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser, userCanOrder } from "@/lib/auth/session";
import {
  consentSchema,
  contactsSchema,
  durationSchema,
  fieldErrors,
  heroSchema,
  occasionSchema,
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

// Все изменения клиент делает СВОЕЙ сессией — их ограничивает RLS
// (только свои заказы и только в статусе draft). Секретный ключ нужен
// лишь для оформления (смена статуса через transition_order).

export type FormState = {
  errors?: FieldErrors;
  // Код общей ошибки: "save", "locked", "closed", "needHero",
  // "needPhotos:<JSON-массив имён>", "incomplete:<коды>"
  formError?: string;
};

function formObject(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

export async function createDraft() {
  const user = await requireUser("/orders/new");
  // Заказы закрыты (ORDERS_OPEN) — черновик создаёт только админ.
  if (!userCanOrder(user)) redirect("/orders/new");
  const supabase = await createClient();
  const { data, error } = await supabase.from("orders").insert({}).select("id").single();
  if (error) throw error;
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
      if (!r.success) return { errors: fieldErrors(r.error) };
      failure = await updateDraft(orderId, r.data);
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
  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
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
        origin,
      }),
    );
  });
  redirect(`/orders/${orderId}`);
}
