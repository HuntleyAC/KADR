// Общее для тестов на настоящем Supabase: временные пользователи и уборка.
// Каждый файл тестов использует свой префикс email, чтобы уборка одного
// файла не удаляла пользователей другого.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SECRET_KEY!;

for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"]) {
  if (!process.env[name]) throw new Error(`Для тестов нужна переменная ${name} в .env.local`);
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient<Database>(url, secretKey, noSession);
export const anon = createClient<Database>(url, publishableKey, noSession);

export type TestUser = { id: string; email: string; db: SupabaseClient<Database> };

// Небольшая картинка PNG 1×1.
export const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

export function testUsers(prefix: string) {
  const runId = randomUUID().slice(0, 8);
  const ids: string[] = [];

  async function make(label: string): Promise<TestUser> {
    const email = `${prefix}-${runId}-${label}@example.com`;
    const password = `${randomUUID()}Aa1!`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    ids.push(data.user.id);

    const db = createClient<Database>(url, publishableKey, noSession);
    const { error: signInError } = await db.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;
    return { id: data.user.id, email, db };
  }

  // Остатки прерванных прогонов этого же файла тестов.
  async function cleanupStale() {
    const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw error;
    await cleanupUsers(
      data.users.filter((u) => u.email?.startsWith(`${prefix}-`) && u.email.endsWith("@example.com")).map((u) => u.id),
    );
  }

  // Анонимный клиент (заказ без входа). Нужен включённый Anonymous sign-ins в Supabase.
  async function makeAnon(): Promise<TestUser> {
    const db = createClient<Database>(url, publishableKey, noSession);
    const { data, error } = await db.auth.signInAnonymously();
    if (error || !data.user) throw error ?? new Error("signInAnonymously: нет пользователя");
    ids.push(data.user.id);
    return { id: data.user.id, email: "", db };
  }

  return { make, makeAnon, cleanupStale, cleanup: () => cleanupUsers(ids) };
}

// Уборка секретным ключом: файлы → оплаты → заказы (герои, фото, журнал —
// каскадом) → пользователи.
export async function cleanupUsers(userIds: string[]) {
  if (!userIds.length) return;
  for (const id of userIds) {
    const { data: folders } = await admin.storage.from("hero-photos").list(id);
    for (const folder of folders ?? []) {
      const { data: files } = await admin.storage.from("hero-photos").list(`${id}/${folder.name}`);
      const paths = (files ?? []).map((f) => `${id}/${folder.name}/${f.name}`);
      if (paths.length) await admin.storage.from("hero-photos").remove(paths);
    }
  }
  const orders = await admin.from("orders").select("id").in("user_id", userIds);
  if (orders.error) throw orders.error;
  const orderIds = orders.data.map((o) => o.id);
  if (orderIds.length) {
    // Файлы генераций: <заказ>/<сцена>/<id>.<ext>.
    for (const orderId of orderIds) {
      const { data: scenes } = await admin.storage.from("generations").list(orderId);
      for (const scene of scenes ?? []) {
        const { data: files } = await admin.storage.from("generations").list(`${orderId}/${scene.name}`);
        const paths = (files ?? []).map((f) => `${orderId}/${scene.name}/${f.name}`);
        if (paths.length) await admin.storage.from("generations").remove(paths);
      }
    }
    await admin.from("payments").delete().in("order_id", orderIds);
    const del = await admin.from("orders").delete().in("id", orderIds);
    if (del.error) throw del.error;
  }
  for (const id of userIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) throw error;
  }
}

// Заполненный черновик: всё, кроме того, что передано в skip.
// Как в приложении: черновик и файлы фото создаёт сервер (секретный ключ),
// поля, героев и строки фото — сам клиент (RLS).
export async function makeOrder(user: TestUser, opts: { photos?: number; skip?: string[] } = {}) {
  const skip = new Set(opts.skip ?? []);
  const { data: style } = await admin.from("styles").select("id").eq("is_active", true).limit(1).single();
  const created = await admin.from("orders").insert({ user_id: user.id }).select("id").single();
  if (created.error) throw created.error;
  const order = await user.db
    .from("orders")
    .update({
      occasion: skip.has("occasion") ? null : "anniversary",
      story: skip.has("story") ? {} : { free: "Мы познакомились в Алматы на катке, и с тех пор каждую зиму возвращаемся туда вдвоём." },
      style_id: skip.has("style") ? null : style!.id,
      duration_sec: skip.has("duration") ? null : 60,
      contact_name: skip.has("contacts") ? null : "Асель",
      contact_telegram: skip.has("contacts") ? null : "@kadr_test",
      consent_data_at: skip.has("consent") ? null : new Date().toISOString(),
    })
    .eq("id", created.data.id)
    .select("id, number")
    .single();
  if (order.error) throw order.error;
  const orderId = order.data.id;

  if (!skip.has("heroes")) {
    const hero = await user.db.from("heroes").insert({ order_id: orderId, name: "Асель", age: 30, role: "partner" }).select("id").single();
    if (hero.error) throw hero.error;
    for (let i = 0; i < (opts.photos ?? 2); i++) {
      const path = `${user.id}/${orderId}/${hero.data.id}-${i}.png`;
      const up = await admin.storage.from("hero-photos").upload(path, png, { contentType: "image/png" });
      if (up.error) throw up.error;
      const row = await user.db.from("hero_photos").insert({ hero_id: hero.data.id, order_id: orderId, storage_path: path });
      if (row.error) throw row.error;
    }
    return { orderId, heroId: hero.data.id, number: order.data.number };
  }
  return { orderId, heroId: null, number: order.data.number };
}

// Оплаченный заказ (статус «Оплачен») — для чата и сцен.
export async function makePaidOrder(user: TestUser, opts: { photos?: number } = {}) {
  const made = await makeOrder(user, opts);
  const submitted = await admin.rpc("transition_order", { p_order_id: made.orderId, p_to: "awaiting_payment", p_actor: user.id });
  if (submitted.error) throw submitted.error;
  const paid = await admin.rpc("confirm_payment", { p_order_id: made.orderId, p_amount_kzt: 45000, p_actor: user.id });
  if (paid.error) throw paid.error;
  return made;
}
