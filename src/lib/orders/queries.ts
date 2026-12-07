import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/session";

// Всё, что читает клиент, читается ЕГО сессией — под RLS.
// Чужой или несуществующий заказ → 404.

export async function getMyOrder(orderId: string) {
  const user = await requireUser(`/orders/${orderId}`);
  const supabase = await createClient();
  const { data: order } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!order) notFound();
  return { user, order, supabase };
}

export async function getMyOrders() {
  const user = await requireUser("/orders");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select("id, number, status, occasion, duration_sec, price_kzt, created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return { user, orders: data };
}

export type HeroWithPhotos = {
  id: string;
  name: string;
  age: number | null;
  role: string;
  photos: { id: string; path: string; url: string | null }[];
};

const SIGNED_URL_SECONDS = 60 * 60;

// Клиент — своей сессией (RLS); админка передаёт клиент с секретным ключом.
export async function getHeroesWithPhotos(
  orderId: string,
  client?: ReturnType<typeof createAdminClient>,
): Promise<HeroWithPhotos[]> {
  const supabase = client ?? (await createClient());
  const { data: heroes, error } = await supabase
    .from("heroes")
    .select("id, name, age, role, hero_photos(id, storage_path, created_at)")
    .eq("order_id", orderId)
    .order("sort")
    .order("created_at");
  if (error) throw error;

  const paths = heroes.flatMap((h) => h.hero_photos.map((p) => p.storage_path));
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("hero-photos").createSignedUrls(paths, SIGNED_URL_SECONDS);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }

  return heroes.map((h) => ({
    id: h.id,
    name: h.name,
    age: h.age,
    role: h.role,
    photos: [...h.hero_photos]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((p) => ({ id: p.id, path: p.storage_path, url: urls.get(p.storage_path) ?? null })),
  }));
}

export async function getActiveStyles() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("styles").select("id, name, description").order("sort");
  if (error) throw error;
  return data;
}

export async function getPrices() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("prices").select("duration_sec, price_kzt").order("duration_sec");
  if (error) throw error;
  return data;
}

// Настройки клиенту недоступны (RLS) — читает сервер секретным ключом
// и отдаёт только то, что можно показать.
export async function getPublicSettings() {
  const admin = createAdminClient();
  const { data, error } = await admin.from("settings").select("key, value").in("key", ["kaspi", "turnaround_text", "photo_retention_days"]);
  if (error) throw error;
  const map = new Map(data.map((r) => [r.key, r.value]));
  const kaspi = (map.get("kaspi") ?? {}) as { recipient?: string; phone?: string; note?: string };
  return {
    kaspi: {
      recipient: kaspi.recipient?.trim() ?? "",
      phone: kaspi.phone?.trim() ?? "",
      note: kaspi.note?.trim() ?? "",
    },
    turnaround: typeof map.get("turnaround_text") === "string" ? (map.get("turnaround_text") as string) : "",
    // Через сколько дней после доставки удаляются фото героев (как в политике конфиденциальности).
    photoRetentionDays: typeof map.get("photo_retention_days") === "number" ? (map.get("photo_retention_days") as number) : 30,
  };
}

// Что ещё не заполнено (та же проверка, что при оформлении).
export async function getMissingFields(orderId: string): Promise<string[]> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("order_missing_fields", { p_order_id: orderId });
  if (error) throw error;
  return data ?? [];
}
