// Живое сравнение (ТРАТИТ ДЕНЬГИ, ~$1): Soul ID + SOUL V2 против Grok Image 2.0
// на одном и том же фото героя заказа, плюс проверка: удаляется ли персонаж Soul ID.
// Запуск: npm run higgsfield:compare -- KADR-1335
// Результат: .higgsfield-compare/ (в .gitignore) — кадры и сводный лист сравнения.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { download, estimate, hf, run, upload } from "./higgsfield-lib.mjs";

const OUT = ".higgsfield-compare";
const args = process.argv.slice(2);
// --no-soul-id: без обучения персонажа Soul ID (его цену API заранее не называет).
const skipSoul = args.includes("--no-soul-id");
const number = Number(
  (args.find((a) => !a.startsWith("--")) ?? "").replace(/\D/g, ""),
);
if (!number) {
  console.error("Укажите заказ: npm run higgsfield:compare -- KADR-1335");
  process.exit(1);
}
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false },
  },
);

const { data: order } = await db
  .from("orders")
  .select("id")
  .eq("number", number)
  .single();
const { data: hero } = await db
  .from("heroes")
  .select("id, name, hero_photos(storage_path, created_at)")
  .eq("order_id", order.id)
  .order("sort")
  .limit(1)
  .single();
const photoPath = [...hero.hero_photos].sort((a, b) =>
  a.created_at.localeCompare(b.created_at),
)[0]?.storage_path;
if (!photoPath) throw new Error("У героя нет фото.");
const { data: blob, error: dlError } = await db.storage
  .from("hero-photos")
  .download(photoPath);
if (dlError) throw dlError;
const photo = await sharp(Buffer.from(await blob.arrayBuffer()))
  .rotate()
  .resize(1568, 1568, { fit: "inside", withoutEnlargement: true })
  .jpeg({ quality: 90 })
  .toBuffer();

// Промпты двух первых сцен заказа (их написал Claude), иначе — запасные.
const { data: scenes } = await db
  .from("scenes")
  .select("number, prompt")
  .eq("order_id", order.id)
  .order("number")
  .limit(2);
const prompts = (scenes ?? []).map((s) => s.prompt).filter(Boolean);
while (prompts.length < 2)
  prompts.push(
    [
      "Warm 3D animated film still of the man at a mountain lake at dawn, holding an old film camera",
      "Warm 3D animated film still of the man laughing in a cozy coffee shop at night",
    ][prompts.length],
  );

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/0-photo.jpg`, photo);
const spent = [];
const requests = [];

console.log(
  `Заказ KADR-${number}, герой «${hero.name}», одно фото. Загружаю фото в Higgsfield…`,
);
const photoUrl = await upload(photo, "image/jpeg");

// --- Grok Image 2.0: фото как референс прямо в запросе ---------------------------
const grok = [];
for (const [i, prompt] of prompts.entries()) {
  const body = {
    prompt: `${prompt}\n\nThe main character must look exactly like the person in the reference photo (same face, hair, age).`,
    image_urls: [photoUrl],
    resolution: "2k",
    aspect_ratio: "16:9",
  };
  const done = `${OUT}/grok-${i + 1}.jpg`;
  // Кадр уже есть (прошлый запуск) — не платим за него снова.
  if (await readFile(done).then(() => true, () => false)) {
    console.log(`Grok, сцена ${i + 1}: уже есть ${done}`);
    grok.push(done);
    continue;
  }
  const est = await estimate("xai/grok-imagine-image-2.0", body);
  console.log(
    `Grok, сцена ${i + 1}: оценка ${est.usd !== undefined ? `$${est.usd}` : est.error}`,
  );
  const r = await run("xai/grok-imagine-image-2.0", body);
  requests.push(r.id);
  if (r.status !== "completed")
    throw new Error(`Grok: ${r.status} ${r.error ?? ""}`);
  spent.push(["Grok Image 2.0 2k", est.usd]);
  const file = `${OUT}/grok-${i + 1}.jpg`;
  await writeFile(
    file,
    await sharp(await download(r.images[0].url))
      .jpeg({ quality: 90 })
      .toBuffer(),
  );
  grok.push(file);
}

// --- Soul ID: обучение персонажа на том же фото → SOUL V2 -------------------------
const soul = [];
if (!skipSoul) {
  console.log("Soul ID: обучаю персонажа на том же фото…");
  const created = await hf("POST", "/v1/custom-references", {
    name: `kadr-compare-${number}`,
    model_version: "v2",
    input_images: [{ type: "image_url", image_url: photoUrl }],
  });
  if (!created.ok)
    throw new Error(`Soul ID: ${created.status} ${created.text}`);
  const refId = created.json.id;
  let ref = created.json;
  const started = Date.now();
  while (!["completed", "failed"].includes(ref.status)) {
    if (Date.now() - started > 30 * 60_000)
      throw new Error("Soul ID: обучение дольше 30 минут");
    await new Promise((ok) => setTimeout(ok, 10_000));
    const s = await hf("GET", `/v1/custom-references/${refId}`);
    if (!s.ok) throw new Error(`Soul ID status: ${s.status} ${s.text}`);
    ref = s.json;
  }
  console.log(
    `Soul ID: ${ref.status} за ${Math.round((Date.now() - started) / 1000)} с${ref.fail_reason ? ` (${ref.fail_reason})` : ""}`,
  );

  if (ref.status === "completed") {
    for (const [i, prompt] of prompts.entries()) {
      const body = {
        prompt,
        custom_reference_id: refId,
        aspect_ratio: "16:9",
        resolution: "1080p",
        batch_size: 1,
      };
      const est = await estimate("higgsfield-ai/soul/v2/standard", body);
      console.log(
        `SOUL V2, сцена ${i + 1}: оценка ${est.usd !== undefined ? `$${est.usd}` : est.error}`,
      );
      const r = await run("higgsfield-ai/soul/v2/standard", body);
      requests.push(r.id);
      if (r.status !== "completed")
        throw new Error(`SOUL: ${r.status} ${r.error ?? ""}`);
      spent.push(["SOUL V2 1080p", est.usd]);
      const file = `${OUT}/soul-${i + 1}.jpg`;
      await writeFile(
        file,
        await sharp(await download(r.images[0].url))
          .jpeg({ quality: 90 })
          .toBuffer(),
      );
      soul.push(file);
    }
  }

  // --- Можно ли удалить персонажа Soul ID? (в документации не описано) ---------------
  console.log("\nПроверка удаления персонажа Soul ID:");
  const list = await hf("GET", "/v1/custom-references");
  console.log(`  GET /v1/custom-references (список) → ${list.status}`);
  const del = await hf("DELETE", `/v1/custom-references/${refId}`);
  console.log(
    `  DELETE /v1/custom-references/{id} → ${del.status} ${del.text}`,
  );
  const after = await hf("GET", `/v1/custom-references/${refId}`);
  console.log(
    `  GET после удаления → ${after.status} ${after.json?.status ?? after.text}`,
  );
  const deleted = del.ok && (after.status === 404 || after.status === 410);
  console.log(
    `  Итог: ${deleted ? "персонаж удалён через API" : "удалить через API НЕ получилось"}`,
  );
}

// Файлы генераций у Higgsfield больше не нужны — удаляем сразу.
for (const id of requests) await hf("DELETE", `/requests/${id}`);

// Сводный лист: фото | Grok | SOUL по каждой сцене.
const W = 640;
const tile = async (file) =>
  sharp(file).resize(W, 360, { fit: "contain", background: "#fff" }).toBuffer();
const rows = [];
for (let i = 0; i < prompts.length; i++) {
  const cells = [`${OUT}/0-photo.jpg`, grok[i], soul[i]].filter(Boolean);
  rows.push(await Promise.all(cells.map(tile)));
}
const cols = soul.length ? 3 : 2;
const sheet = sharp({
  create: {
    width: W * cols,
    height: 360 * rows.length,
    channels: 3,
    background: "#fff",
  },
}).composite(
  rows.flatMap((cells, r) =>
    cells.map((input, c) => ({ input, left: c * W, top: r * 360 })),
  ),
);
await sheet.jpeg({ quality: 88 }).toFile(`${OUT}/compare.jpg`);

const total = spent.reduce((s, [, usd]) => s + (usd ?? 0), 0);
console.log(
  `\nСтолбцы листа ${OUT}/compare.jpg: фото | Grok Image 2.0${soul.length ? " | SOUL V2 + Soul ID" : ""}.`,
);
console.log(
  `Оценка потраченного на кадры: $${total.toFixed(3)} (обучение Soul ID — отдельно, цена не оценивается).`,
);
