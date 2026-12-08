/**
 * Тесты политик доступа (RLS, права на колонки, Storage) на настоящем Supabase.
 *
 * Создаёт двух временных клиентов (A и B) с адресами rls-test-…@example.com,
 * проверяет, что каждый видит и меняет только своё, и удаляет всё за собой
 * (а заодно остатки прошлых прерванных прогонов).
 * Запуск: npm run test:rls
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, png, testUsers, type TestUser } from "./helpers";

const users = testUsers("rls-test");

let A: TestUser;
let B: TestUser;
let orderA: string;
let heroA: string;
let photoPathA: string;

beforeAll(async () => {
  await users.cleanupStale();
  A = await users.make("a");
  B = await users.make("b");

  // Черновик и файл фото создаёт сервер (startOrder, preparePhotoUpload);
  // героя и строку фото — клиент A сам, как в мастере.
  const order = await admin.from("orders").insert({ user_id: A.id, occasion: "birthday" }).select().single();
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
  const upload = await admin.storage
    .from("hero-photos")
    .upload(photoPathA, png, { contentType: "image/png" });
  if (upload.error) throw upload.error;

  const photo = await A.db
    .from("hero_photos")
    .insert({ hero_id: heroA, order_id: orderA, storage_path: photoPathA });
  if (photo.error) throw photo.error;
});

afterAll(async () => {
  await users.cleanup();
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

  it("клиент не создаёт заказы напрямую — только сервер (Turnstile и лимит с IP)", async () => {
    expect((await A.db.from("orders").insert({})).error).not.toBeNull();
    expect((await A.db.from("orders").insert({ occasion: "birthday" })).error).not.toBeNull();
    expect((await A.db.from("orders").insert({ status: "paid" })).error).not.toBeNull();
    expect((await A.db.from("orders").insert({ user_id: B.id })).error).not.toBeNull();
  });

  it("клиент не загружает фото напрямую даже в свой черновик — только по ссылке от сервера", async () => {
    const path = `${A.id}/${orderA}/direct.png`;
    const up = await A.db.storage.from("hero-photos").upload(path, png, { contentType: "image/png" });
    expect(up.error).not.toBeNull();
    // По одноразовой ссылке (её выдаёт preparePhotoUpload) — можно.
    const ticket = await admin.storage.from("hero-photos").createSignedUploadUrl(`${A.id}/${orderA}/signed.png`);
    const signed = await A.db.storage.from("hero-photos").uploadToSignedUrl(ticket.data!.path, ticket.data!.token, png, { contentType: "image/png" });
    expect(signed.error).toBeNull();
    await admin.storage.from("hero-photos").remove([`${A.id}/${orderA}/signed.png`]);
  });

  it("строку фото без загруженного файла клиент не добавит", async () => {
    const row = await A.db.from("hero_photos").insert({ hero_id: heroA, order_id: orderA, storage_path: `${A.id}/${orderA}/missing.png` });
    expect(row.error).not.toBeNull();
  });

  it("бакет фото: не больше 10 МБ и только JPEG/PNG/WEBP", async () => {
    const { data } = await admin.storage.getBucket("hero-photos");
    expect(data?.file_size_limit).toBe(10 * 1024 * 1024);
    expect(data?.allowed_mime_types).toEqual(["image/jpeg", "image/png", "image/webp"]);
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

  it("лист ожидания: ни гость, ни клиент не читают и не пишут напрямую", async () => {
    for (const db of [anon, A.db]) {
      const read = await db.from("waitlist").select("email");
      expect(read.data ?? []).toEqual([]);
      const write = await db.from("waitlist").insert({ email: "rls-test-waitlist@example.com" });
      expect(write.error).not.toBeNull();
    }
    const check = await admin.from("waitlist").select("id").eq("email", "rls-test-waitlist@example.com");
    expect(check.data).toEqual([]);
  });

  it("без входа заказы не видны вовсе", async () => {
    const { data } = await anon.from("orders").select("id");
    expect(data ?? []).toEqual([]);
  });
});
