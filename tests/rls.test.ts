/**
 * Тесты политик доступа (RLS, права на колонки, Storage) на настоящем Supabase.
 *
 * Создаёт двух временных клиентов (A и B) с адресами rls-test-…@example.com,
 * проверяет, что каждый видит и меняет только своё, и удаляет всё за собой
 * (а заодно остатки прошлых прерванных прогонов).
 * Запуск: npm run test:rls
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SECRET_KEY!;

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secretKey, noSession);
const anon = createClient(url, publishableKey, noSession);

type TestUser = { id: string; email: string; db: SupabaseClient };
const runId = randomUUID().slice(0, 8);
const created: { users: string[] } = { users: [] };

async function makeUser(label: string): Promise<TestUser> {
  const email = `rls-test-${runId}-${label}@example.com`;
  const password = `${randomUUID()}Aa1!`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  created.users.push(data.user.id);

  const db = createClient(url, publishableKey, noSession);
  const { error: signInError } = await db.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, db };
}

// Небольшая картинка PNG 1×1 для проверки загрузки.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

let A: TestUser;
let B: TestUser;
let orderA: string;
let heroA: string;
let photoPathA: string;

beforeAll(async () => {
  for (const v of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"]) {
    if (!process.env[v]) throw new Error(`Для тестов RLS нужна переменная ${v} в .env.local`);
  }
  await cleanupStale();
  A = await makeUser("a");
  B = await makeUser("b");

  // Клиент A создаёт черновик, героя и загружает фото — всё штатно.
  const order = await A.db.from("orders").insert({ occasion: "birthday" }).select().single();
  if (order.error) throw order.error;
  orderA = order.data.id;

  const hero = await A.db
    .from("heroes")
    .insert({ order_id: orderA, name: "Айгерим", role: "me" })
    .select()
    .single();
  if (hero.error) throw hero.error;
  heroA = hero.data.id;

  photoPathA = `${A.id}/${orderA}/photo-1.png`;
  const upload = await A.db.storage
    .from("hero-photos")
    .upload(photoPathA, png, { contentType: "image/png" });
  if (upload.error) throw upload.error;

  const photo = await A.db
    .from("hero_photos")
    .insert({ hero_id: heroA, order_id: orderA, storage_path: photoPathA });
  if (photo.error) throw photo.error;
});

// Уборка секретным ключом: файлы → оплаты → заказы (герои и фото удалятся каскадом) → пользователи.
async function cleanup(userIds: string[]) {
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
    await admin.from("payments").delete().in("order_id", orderIds);
    const del = await admin.from("orders").delete().in("id", orderIds);
    if (del.error) throw del.error;
  }
  for (const id of userIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) throw error;
  }
}

// Остатки прерванных прогонов: пользователи rls-test-…@example.com.
async function cleanupStale() {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const stale = data.users
    .filter((u) => u.email?.startsWith("rls-test-") && u.email.endsWith("@example.com"))
    .map((u) => u.id);
  await cleanup(stale);
}

afterAll(async () => {
  await cleanup(created.users);
});

describe("штатная работа клиента", () => {
  it("видит свой заказ, героя и фото", async () => {
    const { data } = await A.db.from("orders").select("id, status, user_id").eq("id", orderA).single();
    expect(data).toMatchObject({ id: orderA, status: "draft", user_id: A.id });

    const heroes = await A.db.from("heroes").select("id").eq("order_id", orderA);
    expect(heroes.data).toHaveLength(1);

    const photos = await A.db.from("hero_photos").select("id").eq("order_id", orderA);
    expect(photos.data).toHaveLength(1);
  });

  it("правит свой черновик", async () => {
    const { data, error } = await A.db
      .from("orders")
      .update({ duration_sec: 60 })
      .eq("id", orderA)
      .select("duration_sec");
    expect(error).toBeNull();
    expect(data).toEqual([{ duration_sec: 60 }]);
  });

  it("скачивает своё фото", async () => {
    const { error } = await A.db.storage.from("hero-photos").download(photoPathA);
    expect(error).toBeNull();
  });
});

describe("клиент не видит и не трогает чужой заказ", () => {
  it("не видит чужой заказ, героев, фото", async () => {
    expect((await B.db.from("orders").select("id").eq("id", orderA)).data).toEqual([]);
    expect((await B.db.from("heroes").select("id").eq("order_id", orderA)).data).toEqual([]);
    expect((await B.db.from("hero_photos").select("id").eq("order_id", orderA)).data).toEqual([]);
  });

  it("не меняет чужой заказ", async () => {
    const { data } = await B.db
      .from("orders")
      .update({ occasion: "wedding" })
      .eq("id", orderA)
      .select();
    expect(data ?? []).toEqual([]);
    const check = await admin.from("orders").select("occasion").eq("id", orderA).single();
    expect(check.data?.occasion).toBe("birthday");
  });

  it("не удаляет чужой заказ и чужого героя", async () => {
    await B.db.from("orders").delete().eq("id", orderA);
    await B.db.from("heroes").delete().eq("id", heroA);
    expect((await admin.from("orders").select("id").eq("id", orderA)).data).toHaveLength(1);
    expect((await admin.from("heroes").select("id").eq("id", heroA)).data).toHaveLength(1);
  });

  it("не добавляет героя в чужой заказ", async () => {
    const { error } = await B.db.from("heroes").insert({ order_id: orderA, name: "X", role: "other" });
    expect(error).not.toBeNull();
  });

  it("не привязывает фото к чужому заказу", async () => {
    const { error } = await B.db.from("hero_photos").insert({
      hero_id: heroA,
      order_id: orderA,
      storage_path: `${B.id}/${orderA}/x.png`,
    });
    expect(error).not.toBeNull();
  });

  it("не скачивает чужое фото и не видит чужую папку", async () => {
    const { error } = await B.db.storage.from("hero-photos").download(photoPathA);
    expect(error).not.toBeNull();
    const list = await B.db.storage.from("hero-photos").list(`${A.id}/${orderA}`);
    expect(list.data ?? []).toEqual([]);
  });

  it("не загружает файл в чужую папку", async () => {
    const path = `${A.id}/${orderA}/from-b.png`;
    const { error } = await B.db.storage.from("hero-photos").upload(path, png, { contentType: "image/png" });
    expect(error).not.toBeNull();
  });

  it("не загружает в свою папку файл для чужого заказа", async () => {
    const path = `${B.id}/${orderA}/sneaky.png`;
    const { error } = await B.db.storage.from("hero-photos").upload(path, png, { contentType: "image/png" });
    expect(error).not.toBeNull();
  });

  it("не удаляет чужое фото из хранилища", async () => {
    await B.db.storage.from("hero-photos").remove([photoPathA]);
    const { error } = await admin.storage.from("hero-photos").download(photoPathA);
    expect(error).toBeNull();
  });
});

describe("статус и служебные поля меняет только сервер", () => {
  it("клиент не меняет статус своего заказа", async () => {
    const { error } = await A.db.from("orders").update({ status: "paid" }).eq("id", orderA);
    expect(error).not.toBeNull();
    const check = await admin.from("orders").select("status").eq("id", orderA).single();
    expect(check.data?.status).toBe("draft");
  });

  it("клиент не меняет цену и не подставляет финальный ролик", async () => {
    expect((await A.db.from("orders").update({ price_kzt: 1 }).eq("id", orderA)).error).not.toBeNull();
    expect(
      (await A.db.from("orders").update({ final_video_path: "x.mp4" }).eq("id", orderA)).error,
    ).not.toBeNull();
  });

  it("клиент не создаёт заказ сразу оплаченным или на чужое имя", async () => {
    expect((await A.db.from("orders").insert({ status: "paid" })).error).not.toBeNull();
    expect((await A.db.from("orders").insert({ user_id: B.id })).error).not.toBeNull();
  });

  it("клиент не пишет в журнал и в оплаты", async () => {
    const ev = await A.db
      .from("order_events")
      .insert({ order_id: orderA, from_status: "draft", to_status: "paid" });
    expect(ev.error).not.toBeNull();
    const pay = await A.db.from("payments").insert({ order_id: orderA, amount_kzt: 100 });
    expect(pay.error).not.toBeNull();
  });

  it("после оформления клиент больше не правит заказ", async () => {
    // Сервер (секретный ключ) переводит заказ дальше — как будет делать логика фазы 3.
    const upd = await admin.from("orders").update({ status: "awaiting_payment" }).eq("id", orderA);
    expect(upd.error).toBeNull();

    const { data } = await A.db.from("orders").update({ duration_sec: 120 }).eq("id", orderA).select();
    expect(data ?? []).toEqual([]);
    const hero = await A.db.from("heroes").insert({ order_id: orderA, name: "Поздно", role: "other" });
    expect(hero.error).not.toBeNull();

    const path = `${A.id}/${orderA}/late.png`;
    const up = await A.db.storage.from("hero-photos").upload(path, png, { contentType: "image/png" });
      expect(up.error).not.toBeNull();

    // Но по-прежнему видит свой заказ.
    expect((await A.db.from("orders").select("id").eq("id", orderA)).data).toHaveLength(1);
  });
});

describe("справочники и настройки", () => {
  it("стили и цены видны без входа", async () => {
    const styles = await anon.from("styles").select("name");
    expect(styles.data?.length).toBeGreaterThanOrEqual(2);
    const prices = await anon.from("prices").select("duration_sec, price_kzt").order("duration_sec");
    expect(prices.data?.map((p) => p.duration_sec)).toEqual([30, 60, 120]);
  });

  it("настройки (реквизиты, системный промпт) клиенту недоступны", async () => {
    const asClient = await A.db.from("settings").select("key");
    expect(asClient.data ?? []).toEqual([]);
    const asAnon = await anon.from("settings").select("key");
    expect(asAnon.data ?? []).toEqual([]);
  });

  it("клиент не меняет цены", async () => {
    const { data } = await A.db.from("prices").update({ price_kzt: 1 }).eq("duration_sec", 30).select();
    expect(data ?? []).toEqual([]);
    const check = await admin.from("prices").select("price_kzt").eq("duration_sec", 30).single();
    expect(check.data?.price_kzt).toBe(22500);
  });

  it("без входа заказы не видны вовсе", async () => {
    const { data } = await anon.from("orders").select("id");
    expect(data ?? []).toEqual([]);
  });
});
