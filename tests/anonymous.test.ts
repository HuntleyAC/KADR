/**
 * Заказ без входа (анонимная сессия Supabase) — на настоящем Supabase:
 * доступ, формат контактов в базе, оформление с введённым email, личная ссылка,
 * лимиты с IP и очистка старых анонимных черновиков вместе с фото.
 * Нужен включённый Anonymous sign-ins (Supabase → Authentication → Sign In / Providers).
 * Запуск: npm run test:rls
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, makeOrder, png, testUsers, type TestUser } from "./helpers";
import { purgeStaleAnonymous } from "@/lib/orders/purge";
import { getOrderByToken } from "@/lib/orders/shared";
import { ipHash } from "@/lib/security/ip-hash";

const users = testUsers("anon-test");
let A: TestUser;
let other: TestUser;

beforeAll(async () => {
  await users.cleanupStale();
  A = await users.makeAnon();
  other = await users.make("other");
});
afterAll(() => users.cleanup());

const missing = async (orderId: string) => (await admin.rpc("order_missing_fields", { p_order_id: orderId })).data ?? [];
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

describe("анонимный клиент", () => {
  it("сессия анонимная, без email", async () => {
    const { data } = await admin.auth.admin.getUserById(A.id);
    expect(data.user?.is_anonymous).toBe(true);
    expect(data.user?.email ?? "").toBe("");
  });

  it("видит только свои заказы", async () => {
    const { orderId } = await makeOrder(other, { photos: 0, skip: ["heroes"] });
    const { data } = await A.db.from("orders").select("id").eq("id", orderId);
    expect(data).toEqual([]);
  });

  it("формат телефона и Telegram проверяет база", async () => {
    const { orderId } = await makeOrder(A, { skip: ["contacts", "heroes"] });
    type Patch = { contact_name?: string; contact_phone?: string; contact_telegram?: string; contact_email?: string };
    const upd = (patch: Patch) => A.db.from("orders").update(patch).eq("id", orderId).select("id");
    expect((await upd({ contact_phone: "87011234567" })).error).not.toBeNull();
    expect((await upd({ contact_telegram: "asel" })).error).not.toBeNull();
    expect((await upd({ contact_email: "не-email" })).error).not.toBeNull();
    const ok = await upd({ contact_name: "Асель", contact_phone: "+77011234567", contact_telegram: "@asel_k" });
    expect(ok.error).toBeNull();
    expect(ok.data).toHaveLength(1);
  });

  it("без имени и телефона/Telegram оформить нельзя; с ними — можно, email — введённый клиентом", async () => {
    const { orderId } = await makeOrder(A, { skip: ["contacts"] });
    expect(await missing(orderId)).toContain("contacts");
    await A.db.from("orders").update({ contact_name: "Асель" }).eq("id", orderId);
    expect(await missing(orderId)).toContain("contacts");
    await A.db.from("orders").update({ contact_telegram: "@asel_k", contact_email: "asel@example.com" }).eq("id", orderId);
    expect(await missing(orderId)).toEqual([]);

    const { data, error } = await admin.rpc("transition_order", { p_order_id: orderId, p_to: "awaiting_payment", p_actor: A.id });
    expect(error).toBeNull();
    expect(data).toMatchObject({ status: "awaiting_payment", contact_email: "asel@example.com", contact_telegram: "@asel_k" });
    expect(data!.access_token).toMatch(/^[0-9a-f]{64}$/);
  });

  it("старые контакты (мессенджер + ник) больше не засчитываются", async () => {
    const { orderId } = await makeOrder(A, { skip: ["contacts"] });
    await admin.from("orders").update({ contact_messenger: "whatsapp", contact_handle: "+77011234567" }).eq("id", orderId);
    expect(await missing(orderId)).toEqual(["contacts"]);
  });

  it("анонимный клиент тоже не создаёт заказ и не грузит фото напрямую", async () => {
    expect((await A.db.from("orders").insert({})).error).not.toBeNull();
    const { orderId } = await makeOrder(A, { skip: ["heroes"] });
    const up = await A.db.storage.from("hero-photos").upload(`${A.id}/${orderId}/direct.png`, png, { contentType: "image/png" });
    expect(up.error).not.toBeNull();
  });

  it("личная ссылка: только номер, статус и сумма; черновик и неверный токен — ничего", async () => {
    const submitted = await makeOrder(A);
    await admin.rpc("transition_order", { p_order_id: submitted.orderId, p_to: "awaiting_payment", p_actor: A.id });
    const draft = await makeOrder(A, { skip: ["heroes"] });
    const { data: rows } = await admin.from("orders").select("id, access_token").in("id", [submitted.orderId, draft.orderId]);
    const token = (id: string) => rows!.find((r) => r.id === id)!.access_token;

    expect(await getOrderByToken(token(submitted.orderId))).toEqual({ number: submitted.number, status: "awaiting_payment", price_kzt: 45000 });
    expect(await getOrderByToken(token(draft.orderId))).toBeNull();
    expect(await getOrderByToken("0".repeat(64))).toBeNull();
    expect(await getOrderByToken("not-a-token")).toBeNull();
  });

  it("токены разные и клиент не может их менять", async () => {
    const a = await makeOrder(A, { skip: ["heroes"] });
    const b = await makeOrder(A, { skip: ["heroes"] });
    const { data } = await admin.from("orders").select("access_token").in("id", [a.orderId, b.orderId]);
    expect(new Set(data!.map((r) => r.access_token)).size).toBe(2);
    const { error } = await A.db.from("orders").update({ access_token: "f".repeat(64) } as never).eq("id", a.orderId);
    expect(error).not.toBeNull();
  });
});

describe("лимиты с одного IP", () => {
  it("пропускает limit раз за окно, дальше отказывает; корзины и адреса независимы", async () => {
    const ip = ipHash(`test-${randomUUID()}`);
    const take = (bucket: string, hash = ip) =>
      admin.rpc("rate_limit_take", { p_bucket: bucket, p_ip_hash: hash, p_limit: 3, p_window: "1 hour" }).then((r) => r.data);
    try {
      expect([await take("photo"), await take("photo"), await take("photo")]).toEqual([true, true, true]);
      expect(await take("photo")).toBe(false);
      expect(await take("draft")).toBe(true);
      expect(await take("photo", ipHash(`test-${randomUUID()}`))).toBe(true);
    } finally {
      await admin.from("rate_limit_hits").delete().eq("ip_hash", ip);
    }
  });

  it("старые попытки не считаются", async () => {
    const ip = ipHash(`test-${randomUUID()}`);
    try {
      await admin.from("rate_limit_hits").insert([1, 2, 3].map(() => ({ bucket: "draft", ip_hash: ip, created_at: daysAgo(1) })));
      const { data } = await admin.rpc("rate_limit_take", { p_bucket: "draft", p_ip_hash: ip, p_limit: 3, p_window: "1 hour" });
      expect(data).toBe(true);
    } finally {
      await admin.from("rate_limit_hits").delete().eq("ip_hash", ip);
    }
  });

  it("клиенту таблица лимитов и функции очистки недоступны", async () => {
    expect((await A.db.rpc("rate_limit_take", { p_bucket: "draft", p_ip_hash: "x", p_limit: 1000, p_window: "1 hour" })).error).not.toBeNull();
    const { data } = await A.db.from("rate_limit_hits").select("id").limit(1);
    expect(data ?? []).toEqual([]);
    expect((await A.db.rpc("stale_anonymous_drafts", { p_days: 0 })).error).not.toBeNull();
    expect((await A.db.rpc("stale_anonymous_users", { p_days: 0 })).error).not.toBeNull();
  });
});

describe("очистка старых анонимных черновиков", () => {
  it("удаляет черновик без контактов старше 7 дней вместе со всеми файлами; остальное не трогает", async () => {
    const stale = await makeOrder(A, { skip: ["contacts"], photos: 1 });
    // Недозагруженный файл без строки в hero_photos — тоже должен исчезнуть.
    const orphan = `${A.id}/${stale.orderId}/orphan.png`;
    await admin.storage.from("hero-photos").upload(orphan, png, { contentType: "image/png" });
    const withContacts = await makeOrder(A, { photos: 1 });
    const fresh = await makeOrder(A, { skip: ["contacts"], photos: 1 });
    const notAnonymous = await makeOrder(other, { skip: ["contacts"], photos: 1 });
    for (const id of [stale.orderId, withContacts.orderId, notAnonymous.orderId]) {
      await admin.from("orders").update({ created_at: daysAgo(8) }).eq("id", id);
    }

    const result = await purgeStaleAnonymous();
    expect(result.orders).toBeGreaterThanOrEqual(1);

    const { data: left } = await admin
      .from("orders")
      .select("id")
      .in("id", [stale.orderId, withContacts.orderId, fresh.orderId, notAnonymous.orderId]);
    expect(new Set(left!.map((o) => o.id))).toEqual(new Set([withContacts.orderId, fresh.orderId, notAnonymous.orderId]));
    const { data: files } = await admin.storage.from("hero-photos").list(`${A.id}/${stale.orderId}`);
    expect(files ?? []).toEqual([]);
    const { data: kept } = await admin.storage.from("hero-photos").list(`${A.id}/${withContacts.orderId}`);
    expect(kept).toHaveLength(1);
  });

  it("не удаляет свежего анонимного пользователя без заказов", async () => {
    const fresh = await users.makeAnon();
    await purgeStaleAnonymous();
    const { data } = await admin.auth.admin.getUserById(fresh.id);
    expect(data.user?.id).toBe(fresh.id);
  });
});
