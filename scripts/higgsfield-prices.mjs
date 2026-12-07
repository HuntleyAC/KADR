// Цены Higgsfield для выбора моделей (шаг 1 фазы 5). Генерации НЕ запускает:
// только POST /estimate/{модель} — оценка для нашего аккаунта.
// Считает и стоимость целого фильма: N сцен × (варианты кадра + дубли видео).
// Запуск: npm run higgsfield:prices
import sharp from "sharp";
import { estimate, upload } from "./higgsfield-lib.mjs";

const KEYFRAMES = 3; // вариантов кадра на сцену
const TAKES = 2; // дублей видео на сцену
const LIMIT = 25; // лимит расходов на заказ, $
const DURATIONS = [30, 60, 120];
const PROMPT = "Warm 3D animated film still: a young man on a mountain lake shore at dawn, holding an old film camera";

// Картинка-заглушка для полей с URL (оценка не смотрит на содержимое, но URL должен быть настоящим).
const placeholder = await sharp({ create: { width: 512, height: 512, channels: 3, background: "#888" } }).jpeg().toBuffer();
const imageUrl = await upload(placeholder, "image/jpeg");

const image = {
  "SOUL V2 1080p (1 кадр)": ["higgsfield-ai/soul/v2/standard", { prompt: PROMPT, aspect_ratio: "16:9", resolution: "1080p", batch_size: 1 }],
  "SOUL V2 1080p (4 кадра за раз)": ["higgsfield-ai/soul/v2/standard", { prompt: PROMPT, aspect_ratio: "16:9", resolution: "1080p", batch_size: 4 }],
  "SOUL V2 720p (1 кадр)": ["higgsfield-ai/soul/v2/standard", { prompt: PROMPT, aspect_ratio: "16:9", resolution: "720p", batch_size: 1 }],
  "Grok Image 2.0 2k": ["xai/grok-imagine-image-2.0", { prompt: PROMPT, image_urls: [imageUrl], resolution: "2k", aspect_ratio: "16:9" }],
  "Grok Image 2.0 1k": ["xai/grok-imagine-image-2.0", { prompt: PROMPT, image_urls: [imageUrl], resolution: "1k", aspect_ratio: "16:9" }],
};
const video = {
  "Kling 3.0 Pro 10 с": ["kling-video/v3.0/pro/image-to-video", { image_url: imageUrl, prompt: PROMPT, duration: 10, sound: "off" }],
  "Kling 3.0 Standard 10 с": ["kling-video/v3.0/std/image-to-video", { image_url: imageUrl, prompt: PROMPT, duration: 10, sound: "off" }],
  "Seedance 2.0 720p 10 с": ["bytedance/seedance-2.0/image-to-video", { image_url: imageUrl, prompt: PROMPT, duration: 10, resolution: "720p", generate_audio: false }],
  "Seedance 2.0 1080p 10 с": ["bytedance/seedance-2.0/image-to-video", { image_url: imageUrl, prompt: PROMPT, duration: 10, resolution: "1080p", generate_audio: false }],
  "Seedance 2.5 720p 10 с": ["bytedance/seedance-2.5/image-to-video", { image_url: imageUrl, prompt: PROMPT, duration: 10, resolution: "720p", generate_audio: false }],
  "Seedance 2.5 1080p 10 с": ["bytedance/seedance-2.5/image-to-video", { image_url: imageUrl, prompt: PROMPT, duration: 10, resolution: "1080p", generate_audio: false }],
};

// Ставка из описания тарифа: Kling — «sound=off): $X», Seedance — «720p: $X».
function rateFor(name, tariff) {
  const key = name.startsWith("Kling") ? "sound=off): $" : `${name.match(/\d+p/)[0]}: $`;
  const at = tariff.indexOf(key);
  return at < 0 ? NaN : parseFloat(tariff.slice(at + key.length));
}
const prices = {};
for (const [name, [endpoint, body]] of Object.entries({ ...image, ...video })) {
  const est = await estimate(endpoint, body);
  if (est.tariff) {
    const rate = rateFor(name, est.tariff);
    prices[name] = Number.isFinite(rate) ? { usd: rate * body.duration, note: `$${rate}/с × ${body.duration} с` } : { error: est.tariff };
  } else prices[name] = est;
}
// Обучение персонажа Soul ID — оценка в документации не описана; пробуем.
prices["Soul ID: обучение персонажа"] = await estimate("v1/custom-references", {
  name: "estimate",
  model_version: "v2",
  input_images: [{ type: "image_url", image_url: imageUrl }],
});

console.log("\nЦена одной генерации (оценка Higgsfield для этого аккаунта):");
for (const [name, p] of Object.entries(prices)) console.log(`  ${name.padEnd(34)} ${"usd" in p ? `$${p.usd.toFixed(3)}${p.note ? `  (${p.note})` : ""}` : `нет оценки: ${p.error}`}`);

// Цена кадров на сцену: SOUL — дешевле из «3 по одному» и «4 за раз».
const perSceneImage = {
  "SOUL V2 1080p": Math.min(KEYFRAMES * (prices["SOUL V2 1080p (1 кадр)"].usd ?? NaN), Math.ceil(KEYFRAMES / 4) * (prices["SOUL V2 1080p (4 кадра за раз)"].usd ?? NaN)),
  "SOUL V2 720p": KEYFRAMES * (prices["SOUL V2 720p (1 кадр)"].usd ?? NaN),
  "Grok Image 2.0 2k": KEYFRAMES * (prices["Grok Image 2.0 2k"].usd ?? NaN),
  "Grok Image 2.0 1k": KEYFRAMES * (prices["Grok Image 2.0 1k"].usd ?? NaN),
};
const perSceneVideo = Object.fromEntries(Object.keys(video).map((k) => [k, TAKES * (prices[k].usd ?? NaN)]));

console.log(`\nФильм: ${KEYFRAMES} варианта кадра + ${TAKES} дубля видео на каждую 10-секундную сцену (без Claude и без обучения Soul ID):`);
console.log(`  ${"Кадры + видео".padEnd(44)} ${DURATIONS.map((d) => `${d} с`.padStart(9)).join("")}`);
for (const [img, imgUsd] of Object.entries(perSceneImage)) {
  for (const [vid, vidUsd] of Object.entries(perSceneVideo)) {
    if (Number.isNaN(imgUsd) || Number.isNaN(vidUsd)) continue;
    const cells = DURATIONS.map((d) => {
      const usd = (d / 10) * (imgUsd + vidUsd);
      return `${usd > LIMIT ? "!" : " "}$${usd.toFixed(2)}`.padStart(9);
    });
    console.log(`  ${`${img} + ${vid}`.padEnd(44)} ${cells.join("")}`);
  }
}
console.log(`\n«!» — дороже лимита $${LIMIT} на заказ.`);
