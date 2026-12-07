/**
 * Генерации Higgsfield — на настоящем Supabase, с заглушкой Higgsfield (e2e/mock-higgsfield.mjs,
 * настоящий Higgsfield не вызывается и денег не тратит; он — в npm run test:higgsfield).
 * Проверяет: доступ к таблице и файлам, предложение → подтверждение → файл в Storage,
 * повторный результат (второй webhook) без второго скачивания и второй оплаты, 429 → очередь,
 * модерацию, лимит расходов, выбор одного кадра, видео только из выбранного кадра.
 * Запуск: npm run test:rls
 */
import { spawn, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, makePaidOrder, testUsers, type TestUser } from "./helpers";
import {
  confirmBatch,
  handleResult,
  pollOrder,
  proposeKeyframes,
  proposeVideos,
  pumpQueue,
  rejectBatch,
  selectGeneration,
} from "@/lib/higgsfield/generations";
import { getStatus } from "@/lib/higgsfield/client";
import { getSpend } from "@/lib/spend";

const users = testUsers("gen-test");
const PORT = 3297;
const MOCK = `http://localhost:${PORT}`;
const DELAY = 300;
let C: TestUser;
let mock: ChildProcess;

type MockState = { submits: { prompt: string }[]; downloads: Record<string, number>; deleted: string[] };
const mockState = async () => (await (await fetch(`${MOCK}/__state`)).json()) as MockState;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function setScene(orderId: string, heroId: string, prompt: string, number = 1) {
  const { error } = await admin
    .from("scenes")
    .upsert({ order_id: orderId, number, description: "", prompt, hero_ids: [heroId], updated_by: "admin" }, { onConflict: "order_id,number" });
  if (error) throw error;
}

const rows = async (orderId: string) =>
  (await admin.from("generations").select("*").eq("order_id", orderId).order("created_at")).data ?? [];

// Дождаться, пока заглушка «сгенерирует», и забрать результат опросом.
async function settle(orderId: string) {
  for (let i = 0; i < 20; i++) {
    await wait(DELAY);
    const { active } = await pollOrder(admin, orderId);
    if (!active) return;
  }
  throw new Error("генерации не закончились");
}

beforeAll(async () => {
  process.env.HIGGSFIELD_BASE_URL = MOCK;
  process.env.HIGGSFIELD_API_KEY = "mock-id:mock-secret";
  delete process.env.HIGGSFIELD_WEBHOOK_SECRET;
  mock = spawn("node", ["e2e/mock-higgsfield.mjs"], { env: { ...process.env, MOCK_HF_PORT: String(PORT), MOCK_HF_DELAY_MS: String(DELAY) }, stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    if (await fetch(`${MOCK}/__health`).then((r) => r.ok).catch(() => false)) break;
    await wait(100);
  }
  await users.cleanupStale();
  C = await users.make("client");
}, 60_000);

afterAll(async () => {
  mock?.kill();
  await users.cleanup();
});

describe("доступ", () => {
  it("клиент и гость не видят генерации и их файлы", async () => {
    const { orderId, heroId } = await makePaidOrder(C);
    await setScene(orderId, heroId!, "scene for access test");
    const p = await proposeKeyframes(admin, { orderId, scene: 1, count: 1, createdBy: C.id });
    expect(p.ok).toBe(true);
    // Таблица только для сервера: в ответ — пусто или отказ в доступе.
    expect((await C.db.from("generations").select("id").eq("order_id", orderId)).data ?? []).toEqual([]);
    expect((await anon.from("generations").select("id")).data ?? []).toEqual([]);
    expect((await C.db.from("generations").update({ selected: true }).eq("order_id", orderId).select("id")).data ?? []).toEqual([]);
    const up = await C.db.storage.from("generations").upload(`${orderId}/1/x.jpg`, Buffer.from("x"), { contentType: "image/jpeg" });
    expect(up.error).not.toBeNull();
  });
});

describe("кадр → выбор → видео", { timeout: 90_000 }, () => {
  it("полный путь сцены: деньги считаются один раз, повторный результат ничего не меняет", async () => {
    const { orderId, heroId } = await makePaidOrder(C);
    await fetch(`${MOCK}/__reset`, { method: "POST" });

    // Без промпта сцены кадр не предложить; видео — без выбранного кадра тоже.
    const noPrompt = await proposeKeyframes(admin, { orderId, scene: 1, count: 2, createdBy: C.id });
    expect(noPrompt.ok).toBe(false);
    await setScene(orderId, heroId!, "a couple on the ice rink");
    const noKeyframe = await proposeVideos(admin, { orderId, scene: 1, count: 1, motionPrompt: "slow push-in", createdBy: C.id });
    expect(noKeyframe).toMatchObject({ ok: false });

    // Предложение: 2 варианта, 2 фото героя → $0.10 за кадр. Higgsfield ещё не вызван.
    const p = await proposeKeyframes(admin, { orderId, scene: 1, count: 2, createdBy: C.id });
    if (!p.ok) throw new Error(p.error);
    expect(p.estimateUsd).toBeCloseTo(0.2, 6);
    expect((await mockState()).submits).toEqual([]);
    expect((await rows(orderId)).map((g) => g.status)).toEqual(["proposed", "proposed"]);
    expect((await rows(orderId))[0].prompt).toContain("photos 1-2: Асель");

    expect(await confirmBatch(admin, orderId, p.batchId)).toEqual({ ok: true });
    // Повторное подтверждение того же предложения — уже нечего запускать.
    expect(await confirmBatch(admin, orderId, p.batchId)).toEqual({ ok: false, error: "not_found" });
    expect((await rows(orderId)).map((g) => g.status)).toEqual(["in_progress", "in_progress"]);
    expect((await getSpend(admin, orderId)).committedUsd).toBeCloseTo(0.2, 6);

    await settle(orderId);
    const done = await rows(orderId);
    expect(done.map((g) => g.status)).toEqual(["completed", "completed"]);
    expect(done.every((g) => g.file_path?.startsWith(`${orderId}/1/`) && Number(g.cost_usd) === 0.1)).toBe(true);
    const spend = await getSpend(admin, orderId);
    expect(spend.higgsfieldUsd).toBeCloseTo(0.2, 6);
    expect(spend.committedUsd).toBe(0);

    // Второй webhook / опрос после готовности: не скачивает и не считает ещё раз.
    const again = await handleResult(admin, await getStatus(done[0].job_id!));
    expect(again).toBe("ignored");
    const state = await mockState();
    expect(Object.values(state.downloads)).toEqual([1, 1]);
    expect(new Set(state.deleted).size).toBe(2);
    expect((await getSpend(admin, orderId)).higgsfieldUsd).toBeCloseTo(0.2, 6);

    // Выбор: только один кадр сцены выбран.
    expect(await selectGeneration(admin, orderId, done[0].id)).toEqual({ ok: true });
    expect(await selectGeneration(admin, orderId, done[1].id)).toEqual({ ok: true });
    expect((await rows(orderId)).map((g) => g.selected)).toEqual([false, true]);

    // Видео из выбранного кадра.
    const v = await proposeVideos(admin, { orderId, scene: 1, count: 1, motionPrompt: "slow push-in towards the face", createdBy: C.id });
    if (!v.ok) throw new Error(v.error);
    expect(v.estimateUsd).toBeCloseTo(0.962, 6);
    const video = (await rows(orderId)).find((g) => g.kind === "video")!;
    expect(video.source_id).toBe(done[1].id);
    expect(video.model).toBe("kling-3.0-pro");
    // Не готовое не выбрать.
    expect(await selectGeneration(admin, orderId, video.id)).toEqual({ ok: false, error: "not_ready" });
    expect(await confirmBatch(admin, orderId, v.batchId)).toEqual({ ok: true });
    await settle(orderId);
    const finished = (await rows(orderId)).find((g) => g.kind === "video")!;
    expect(finished.status).toBe("completed");
    expect(finished.file_path).toMatch(/\.mp4$/);
    const sent = (await mockState()).submits.at(-1) as unknown as { body: Record<string, unknown> };
    expect(sent.body).toMatchObject({ duration: 10, sound: "off", prompt: "slow push-in towards the face" });
  });
});

describe("сбои и лимит", { timeout: 90_000 }, () => {
  it("429 — задача ждёт в очереди и уходит со следующей попытки", async () => {
    const { orderId, heroId } = await makePaidOrder(C);
    await setScene(orderId, heroId!, "busy queue [429]");
    const p = await proposeKeyframes(admin, { orderId, scene: 1, count: 1, createdBy: C.id });
    if (!p.ok) throw new Error(p.error);
    await confirmBatch(admin, orderId, p.batchId);
    let [g] = await rows(orderId);
    expect(g.status).toBe("queued");
    expect(g.error).toContain("занят");
    await pumpQueue(admin);
    [g] = await rows(orderId);
    expect(g.status).toBe("in_progress");
    expect(g.attempts).toBe(2);
    await settle(orderId);
    expect((await rows(orderId))[0].status).toBe("completed");
  });

  it("модерация — статус nsfw, деньги не считаются", async () => {
    const { orderId, heroId } = await makePaidOrder(C);
    await setScene(orderId, heroId!, "something [nsfw]");
    const p = await proposeKeyframes(admin, { orderId, scene: 1, count: 1, createdBy: C.id });
    if (!p.ok) throw new Error(p.error);
    await confirmBatch(admin, orderId, p.batchId);
    await settle(orderId);
    const [g] = await rows(orderId);
    expect(g.status).toBe("nsfw");
    expect(g.error).toContain("модерацией");
    const spend = await getSpend(admin, orderId);
    expect(spend.higgsfieldUsd).toBe(0);
    expect(spend.committedUsd).toBe(0);
  });

  it("не помещается в лимит — не запускается; отклонённое не запустить", async () => {
    const { orderId, heroId } = await makePaidOrder(C);
    await setScene(orderId, heroId!, "over the limit");
    // Заказ 60 с — лимит $18: «уже потрачено» $17.95.
    const { error } = await admin.from("generations").insert({
      order_id: orderId,
      scene_number: 2,
      kind: "keyframe",
      batch_id: crypto.randomUUID(),
      model: "grok-image-2.0",
      prompt: "spent",
      status: "completed",
      estimate_usd: 17.95,
      cost_usd: 17.95,
    });
    if (error) throw error;
    const p = await proposeKeyframes(admin, { orderId, scene: 1, count: 1, createdBy: C.id });
    if (!p.ok) throw new Error(p.error);
    expect(await confirmBatch(admin, orderId, p.batchId)).toEqual({ ok: false, error: "limit" });
    expect((await rows(orderId)).find((g) => g.batch_id === p.batchId)?.status).toBe("proposed");
    await rejectBatch(admin, orderId, p.batchId);
    expect(await confirmBatch(admin, orderId, p.batchId)).toEqual({ ok: false, error: "not_found" });
  });

  it("заказ не в работе — генерации не запускаются", async () => {
    const { orderId, heroId } = await makePaidOrder(C);
    await setScene(orderId, heroId!, "cancelled order");
    const p = await proposeKeyframes(admin, { orderId, scene: 1, count: 1, createdBy: C.id });
    if (!p.ok) throw new Error(p.error);
    const { error } = await admin.rpc("transition_order", { p_order_id: orderId, p_to: "cancelled", p_actor: C.id, p_comment: "test" });
    if (error) throw error;
    expect(await confirmBatch(admin, orderId, p.batchId)).toEqual({ ok: false, error: "status" });
  });
});
