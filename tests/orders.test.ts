/**
 * Оформление заказа и смена статусов — на настоящем Supabase.
 * Запуск: npm run test:rls (вместе с тестами доступа)
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, png, testUsers, type TestUser } from "./helpers";

const users = testUsers("orders-test");
let C: TestUser;
let other: TestUser;

// Заполненный черновик: всё, кроме того, что передано в skip.
async function makeOrder(user: TestUser, opts: { photos?: number; skip?: string[] } = {}) {
  const skip = new Set(opts.skip ?? []);
  const { data: style } = await admin.from("styles").select("id").eq("is_active", true).limit(1).single();
  const order = await user.db
    .from("orders")
    .insert({
      occasion: skip.has("occasion") ? null : "anniversary",
      story: skip.has("story") ? {} : { free: "Мы познакомились в Алматы на катке, и с тех пор каждую зиму возвращаемся туда вдвоём." },
      style_id: skip.has("style") ? null : style!.id,
      duration_sec: skip.has("duration") ? null : 60,
      contact_messenger: skip.has("contacts") ? null : "telegram",
      contact_handle: skip.has("contacts") ? null : "@kadr_test",
      consent_data_at: skip.has("consent") ? null : new Date().toISOString(),
    })
    .select("id, number")
    .single();
  if (order.error) throw order.error;
  const orderId = order.data.id;

  if (!skip.has("heroes")) {
    const hero = await user.db.from("heroes").insert({ order_id: orderId, name: "Асель", age: 30, role: "partner" }).select("id").single();
    if (hero.error) throw hero.error;
    for (let i = 0; i < (opts.photos ?? 2); i++) {
      const path = `${user.id}/${orderId}/${hero.data.id}-${i}.png`;
      const up = await user.db.storage.from("hero-photos").upload(path, png, { contentType: "image/png" });
      if (up.error) throw up.error;
      const row = await user.db.from("hero_photos").insert({ hero_id: hero.data.id, order_id: orderId, storage_path: path });
      if (row.error) throw row.error;
    }
    return { orderId, heroId: hero.data.id, number: order.data.number };
  }
  return { orderId, heroId: null, number: order.data.number };
}

function submit(orderId: string, actor: string) {
  return admin.rpc("transition_order", { p_order_id: orderId, p_to: "awaiting_payment", p_actor: actor });
}

beforeAll(async () => {
  await users.cleanupStale();
  C = await users.make("c");
  other = await users.make("other");
});

afterAll(async () => {
  await users.cleanup();
});

describe("номер заказа", () => {
  it("каждый заказ получает номер от 1001, клиент его не меняет", async () => {
    const { orderId, number } = await makeOrder(C, { skip: ["heroes"] });
    expect(number).toBeGreaterThanOrEqual(1001);
    // @ts-expect-error — колонки нет в правах клиента
    const upd = await C.db.from("orders").update({ number: 1 }).eq("id", orderId);
    expect(upd.error).not.toBeNull();
  });
});

describe("фото героя", () => {
  it("не больше 5 фото на героя — даже в обход интерфейса", async () => {
    const { orderId, heroId } = await makeOrder(C, { photos: 5 });
    const path = `${C.id}/${orderId}/${heroId}-6.png`;
    await C.db.storage.from("hero-photos").upload(path, png, { contentType: "image/png" });
    const row = await C.db.from("hero_photos").insert({ hero_id: heroId!, order_id: orderId, storage_path: path });
    expect(row.error?.message).toContain("hero_photo_limit");
  });

  it("HEIC в хранилище не принимается", async () => {
    const { orderId } = await makeOrder(C, { skip: ["heroes"] });
    const up = await C.db.storage.from("hero-photos").upload(`${C.id}/${orderId}/x.heic`, png, { contentType: "image/heic" });
    expect(up.error).not.toBeNull();
  });
});

describe("оформление заказа", () => {
  it("клиент не может вызвать функции смены статуса сам", async () => {
    const { orderId } = await makeOrder(C);
    const r1 = await C.db.rpc("transition_order", { p_order_id: orderId, p_to: "awaiting_payment", p_actor: C.id });
    expect(r1.error).not.toBeNull();
    const r2 = await C.db.rpc("order_missing_fields", { p_order_id: orderId });
    expect(r2.error).not.toBeNull();
    const check = await admin.from("orders").select("status").eq("id", orderId).single();
    expect(check.data?.status).toBe("draft");
  });

  it("заполненный заказ оформляется: цена из справочника, email из входа, запись в журнале", async () => {
    const { orderId } = await makeOrder(C);
    // Клиент пытался подставить свою цену и чужой email — не выйдет.
    await C.db.from("orders").update({ contact_email: "fake@example.com" }).eq("id", orderId);

    const { data, error } = await submit(orderId, C.id);
    expect(error).toBeNull();
    expect(data?.status).toBe("awaiting_payment");

    const { data: price } = await admin.from("prices").select("price_kzt").eq("duration_sec", 60).single();
    expect(data?.price_kzt).toBe(price!.price_kzt);
    expect(data?.contact_email).toBe(C.email);

    const { data: events } = await admin.from("order_events").select("from_status, to_status, actor_id").eq("order_id", orderId);
    expect(events).toEqual([{ from_status: "draft", to_status: "awaiting_payment", actor_id: C.id }]);

    // Клиент видит свой журнал.
    const own = await C.db.from("order_events").select("to_status").eq("order_id", orderId);
    expect(own.data).toEqual([{ to_status: "awaiting_payment" }]);
  });

  it("повторное оформление не проходит", async () => {
    const { orderId } = await makeOrder(C);
    expect((await submit(orderId, C.id)).error).toBeNull();
    const again = await submit(orderId, C.id);
    expect(again.error?.message).toBe("transition_not_allowed");
  });

  it.each([
    ["occasion", ["occasion"]],
    ["story", ["story"]],
    ["heroes", ["heroes"]],
    ["style", ["style"]],
    ["duration", ["duration"]],
    ["contacts", ["contacts"]],
    ["consent", ["consent"]],
  ])("без «%s» заказ не оформляется", async (code, skip) => {
    const { orderId } = await makeOrder(C, { skip });
    const r = await submit(orderId, C.id);
    expect(r.error?.message).toBe("order_incomplete");
    expect(r.error?.details?.split(",")).toContain(code);
    const check = await admin.from("orders").select("status, price_kzt").eq("id", orderId).single();
    expect(check.data).toEqual({ status: "draft", price_kzt: null });
  });

  it("герой без фото — заказ не оформляется", async () => {
    const { orderId } = await makeOrder(C, { photos: 0 });
    const r = await submit(orderId, C.id);
    expect(r.error?.details?.split(",")).toContain("photos");
  });

  it("одного фото на героя достаточно", async () => {
    const { orderId } = await makeOrder(C, { photos: 1 });
    const r = await submit(orderId, C.id);
    expect(r.error).toBeNull();
    expect(r.data?.status).toBe("awaiting_payment");
  });
});

describe("переходы статусов", () => {
  async function submitted() {
    const { orderId } = await makeOrder(other);
    expect((await submit(orderId, other.id)).error).toBeNull();
    return orderId;
  }
  const to = (orderId: string, status: "paid" | "scripting" | "in_production" | "delivered" | "cancelled" | "draft") =>
    admin.rpc("transition_order", { p_order_id: orderId, p_to: status, p_actor: other.id });
  const pay = (orderId: string, amount = 45000, comment?: string) =>
    admin.rpc("confirm_payment", { p_order_id: orderId, p_amount_kzt: amount, p_actor: other.id, p_comment: comment });
  // Оплата → в работе → … Шаг «paid» — только через confirm_payment.
  async function walk(orderId: string, steps: ("paid" | "scripting" | "in_production" | "delivered")[]) {
    for (const s of steps) {
      const r = s === "paid" ? await pay(orderId) : await to(orderId, s);
      expect(r.error, s).toBeNull();
    }
  }

  it("полный путь draft → … → delivered, каждый шаг в журнале", async () => {
    const orderId = await submitted();
    await walk(orderId, ["paid", "scripting", "in_production", "delivered"]);
    const { data: o } = await admin.from("orders").select("status, delivered_at").eq("id", orderId).single();
    expect(o?.status).toBe("delivered");
    expect(o?.delivered_at).not.toBeNull();
    const { count } = await admin.from("order_events").select("id", { count: "exact", head: true }).eq("order_id", orderId);
    expect(count).toBe(5);
  });

  it("перепрыгнуть шаг или вернуться назад нельзя", async () => {
    const orderId = await submitted();
    expect((await to(orderId, "scripting")).error?.message).toBe("transition_not_allowed");
    expect((await to(orderId, "draft")).error?.message).toBe("transition_not_allowed");
  });

  it("отмена — из любого статуса до delivered, но не после", async () => {
    const draft = (await makeOrder(other)).orderId;
    expect((await to(draft, "cancelled")).error).toBeNull();
    expect((await to(draft, "cancelled")).error?.message).toBe("transition_not_allowed");

    const done = await submitted();
    await walk(done, ["paid", "scripting", "in_production", "delivered"]);
    expect((await to(done, "cancelled")).error?.message).toBe("transition_not_allowed");
  });
});

describe("отметка оплаты", () => {
  async function submitted() {
    const { orderId } = await makeOrder(other);
    expect((await submit(orderId, other.id)).error).toBeNull();
    return orderId;
  }
  const pay = (orderId: string, amount: number, comment?: string) =>
    admin.rpc("confirm_payment", { p_order_id: orderId, p_amount_kzt: amount, p_actor: other.id, p_comment: comment });

  it("пишет оплату, ставит «Оплачен» и запись в журнал — одним действием", async () => {
    const orderId = await submitted();
    const r = await pay(orderId, 45000, "  перевод от Асель  ");
    expect(r.error).toBeNull();
    expect(r.data?.status).toBe("paid");
    const { data: payments } = await admin.from("payments").select("amount_kzt, comment, confirmed_by").eq("order_id", orderId);
    expect(payments).toEqual([{ amount_kzt: 45000, comment: "перевод от Асель", confirmed_by: other.id }]);
    const { data: ev } = await admin.from("order_events").select("from_status, to_status, comment").eq("order_id", orderId).order("created_at");
    expect(ev?.at(-1)).toEqual({ from_status: "awaiting_payment", to_status: "paid", comment: "перевод от Асель" });
  });

  it("в «Оплачен» без записи об оплате перевести нельзя", async () => {
    const orderId = await submitted();
    const r = await admin.rpc("transition_order", { p_order_id: orderId, p_to: "paid", p_actor: other.id });
    expect(r.error?.message).toBe("payment_required");
  });

  it("повторная отметка и отметка черновика не пишут оплату", async () => {
    const orderId = await submitted();
    expect((await pay(orderId, 45000)).error).toBeNull();
    expect((await pay(orderId, 45000)).error?.message).toBe("transition_not_allowed");
    const draft = (await makeOrder(other)).orderId;
    expect((await pay(draft, 45000)).error?.message).toBe("transition_not_allowed");
    const { count } = await admin.from("payments").select("id", { count: "exact", head: true }).in("order_id", [orderId, draft]);
    expect(count).toBe(1);
  });

  it("сумма должна быть больше нуля", async () => {
    const orderId = await submitted();
    expect((await pay(orderId, 0)).error?.message).toBe("invalid_amount");
    const { data } = await admin.from("orders").select("status").eq("id", orderId).single();
    expect(data?.status).toBe("awaiting_payment");
  });

  it("клиент сам отметить оплату не может", async () => {
    const orderId = await submitted();
    const r = await other.db.rpc("confirm_payment", { p_order_id: orderId, p_amount_kzt: 1, p_actor: other.id });
    expect(r.error).not.toBeNull();
    const { data } = await admin.from("orders").select("status").eq("id", orderId).single();
    expect(data?.status).toBe("awaiting_payment");
  });
});
