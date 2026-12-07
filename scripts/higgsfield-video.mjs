// Живое сравнение видео (ТРАТИТ ДЕНЬГИ, ≈ $2.70): из одного кадра — по одному видео 10 с
// в Kling 3.0 Pro (1080p) и Seedance 2.0 (720p), без звука. Сохраняет файлы и их вес.
// Запуск: npm run higgsfield:video -- .higgsfield-compare/grok-1.jpg
import { readFile, stat, writeFile } from "node:fs/promises";
import { download, hf, run, upload } from "./higgsfield-lib.mjs";

const OUT = ".higgsfield-compare";
// --only=kling|seedance — одна модель; --name=суффикс файла; второй аргумент — промпт движения.
const flags = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith("--"))
    .map((a) => a.slice(2).split("=")),
);
const [frame, customPrompt] = process.argv
  .slice(2)
  .filter((a) => !a.startsWith("--"));
if (!frame) {
  console.error(
    "Укажите кадр: npm run higgsfield:video -- .higgsfield-compare/grok-1.jpg",
  );
  process.exit(1);
}
const prompt =
  customPrompt ??
  "Gentle cinematic camera push-in; the character breathes, blinks and smiles softly; subtle natural motion of hair and light.";

const imageUrl = await upload(await readFile(frame), "image/jpeg");
const models = {
  "kling-3.0-pro-1080p": [
    "kling-video/v3.0/pro/image-to-video",
    { image_url: imageUrl, prompt, duration: 10, sound: "off" },
    0.0962 * 10,
  ],
  "seedance-2.0-720p": [
    "bytedance/seedance-2.0/image-to-video",
    {
      image_url: imageUrl,
      prompt,
      duration: 10,
      resolution: "720p",
      generate_audio: false,
    },
    0.1735 * 10,
  ],
};

// Обе задачи — параллельно.
const results = await Promise.all(
  Object.entries(models)
    .filter(([name]) => !flags.only || name.startsWith(flags.only))
    .map(async ([model, [endpoint, body, usd]]) => {
      const name = flags.name ? `${model}-${flags.name}` : model;
      const started = Date.now();
      const r = await run(endpoint, body);
      const seconds = Math.round((Date.now() - started) / 1000);
      if (r.status !== "completed")
        return { name, error: `${r.status} ${r.error ?? ""}`, seconds };
      const file = `${OUT}/video-${name}.mp4`;
      await writeFile(file, await download(r.video.url));
      await hf("DELETE", `/requests/${r.id}`);
      return {
        name,
        file,
        mb: (await stat(file)).size / 1024 / 1024,
        seconds,
        usd,
      };
    }),
);

for (const r of results) {
  if (r.error) console.log(`${r.name}: ошибка — ${r.error} (${r.seconds} с)`);
  else
    console.log(
      `${r.name}: ${r.file} — ${r.mb.toFixed(1)} МБ, генерация ${r.seconds} с, по тарифу $${r.usd.toFixed(2)}`,
    );
}
