/**
 * Проверка с НАСТОЯЩИМ Higgsfield (тратит деньги: ~$1,06 за прогон —
 * 1 кадр Grok Image 2.0 ≈ $0,09 и 1 видео Kling 3.0 Pro 10 с ≈ $0,96).
 * Не входит в npm run check — запускается вручную: npm run test:higgsfield
 *
 * Тот же код, что у кнопок карточки (confirmBatch → опрос → selectGeneration), на временном
 * оплаченном заказе: кадр сцены 1 → выбор → видео из него. Проверяет ключ, форматы запросов,
 * оценку, скачивание в Storage и что стоимость совпадает с оценкой. Webhook здесь не
 * участвует (локальный адрес Higgsfield недоступен) — результат забирает опрос.
 */
import sharp from "sharp";
import { afterAll, beforeAll, expect, it } from "vitest";
import { admin, makePaidOrder, testUsers, type TestUser } from "./helpers";
import { confirmBatch, pollOrder, proposeKeyframes, proposeVideos, selectGeneration } from "@/lib/higgsfield/generations";
import { getSpend } from "@/lib/spend";

const users = testUsers("higgsfield-live-test");
let C: TestUser;
let orderId: string;

beforeAll(async () => {
  if (!process.env.HIGGSFIELD_API_KEY?.trim()) throw new Error("Нужен HIGGSFIELD_API_KEY в .env.local");
  delete process.env.HIGGSFIELD_BASE_URL;
  await users.cleanupStale();
  C = await users.make("c");
  const made = await makePaidOrder(C, { photos: 1 });
  orderId = made.orderId;
  // Фото героя: вместо картинки 1×1 — портретная заглушка 768×1024 (без настоящих лиц).
  const { data: photo } = await admin.from("hero_photos").select("storage_path").eq("order_id", orderId).single();
  const image = await sharp({ create: { width: 768, height: 1024, channels: 3, background: { r: 214, g: 170, b: 140 } } }).png().toBuffer();
  await admin.storage.from("hero-photos").upload(photo!.storage_path, image, { contentType: "image/png", upsert: true });
  await admin.from("scenes").insert({
    order_id: orderId,
    number: 1,
    description: "Пара на катке",
    prompt: "Pixar-style 3D animation still: a young woman in a red scarf skating on an outdoor ice rink at dusk, warm city lights, soft snow, cinematic composition",
    hero_ids: [made.heroId!],
    updated_by: "admin",
  });
}, 60_000);

afterAll(async () => {
  await users.cleanup();
});

async function settle() {
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const { active } = await pollOrder(admin, orderId);
    if (!active) return;
  }
  throw new Error("Higgsfield не закончил за 10 минут");
}

const generations = async () => (await admin.from("generations").select("*").eq("order_id", orderId).order("created_at")).data ?? [];

it("кадр → выбор → видео: файлы в Storage, стоимость = оценка", { timeout: 1_500_000 }, async () => {
  const k = await proposeKeyframes(admin, { orderId, scene: 1, count: 1, createdBy: C.id });
  if (!k.ok) throw new Error(k.error);
  console.log(`\nКадр: оценка $${k.estimateUsd}`);
  expect(await confirmBatch(admin, orderId, k.batchId)).toEqual({ ok: true });
  await settle();
  const [keyframe] = await generations();
  console.log(`Кадр: ${keyframe.status}${keyframe.error ? ` — ${keyframe.error}` : ""}, $${keyframe.cost_usd}`);
  expect(keyframe.status).toBe("completed");
  expect(keyframe.file_path).toBeTruthy();
  expect(await selectGeneration(admin, orderId, keyframe.id)).toEqual({ ok: true });

  const v = await proposeVideos(admin, { orderId, scene: 1, count: 1, motionPrompt: "she glides forward smiling, slow camera push-in towards her face", createdBy: C.id });
  if (!v.ok) throw new Error(v.error);
  console.log(`Видео: оценка $${v.estimateUsd}`);
  expect(await confirmBatch(admin, orderId, v.batchId)).toEqual({ ok: true });
  await settle();
  const video = (await generations()).find((g) => g.kind === "video")!;
  console.log(`Видео: ${video.status}${video.error ? ` — ${video.error}` : ""}, $${video.cost_usd}`);
  expect(video.status).toBe("completed");
  const file = await admin.storage.from("generations").download(video.file_path!);
  const size = (await file.data!.arrayBuffer()).byteLength;
  console.log(`Видео: ${(size / 1e6).toFixed(1)} МБ`);
  expect(size).toBeGreaterThan(1_000_000);

  const spend = await getSpend(admin, orderId);
  console.log(`Higgsfield по заказу: $${spend.higgsfieldUsd}`);
  expect(spend.higgsfieldUsd).toBeCloseTo(k.estimateUsd + v.estimateUsd, 4);
});
