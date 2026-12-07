// Модели Higgsfield, которые умеет KADR (решение 2026-12-07):
// кадры — Grok Image 2.0 (фото героев референсами, без обучения на них);
// видео — Kling 3.0 Pro 1080p по умолчанию или Seedance 2.0 720p (Справочники).
// Поля запросов — со страниц моделей на docs.higgsfield.ai.
import { estimate } from "./client";

export const VIDEO_SECONDS = 10;
// Grok принимает до 10 референсов.
export const MAX_REFERENCES = 10;

export const IMAGE_MODEL = {
  id: "grok-image-2.0",
  label: "Grok Image 2.0 2k",
  endpoint: "xai/grok-imagine-image-2.0",
  body: (prompt: string, referenceUrls: string[]) => ({ prompt, image_urls: referenceUrls, resolution: "2k", aspect_ratio: "16:9" }),
} as const;

export const VIDEO_MODELS = {
  "kling-3.0-pro": {
    label: "Kling 3.0 Pro 1080p",
    endpoint: "kling-video/v3.0/pro/image-to-video",
    body: (imageUrl: string, prompt: string) => ({ image_url: imageUrl, prompt, duration: VIDEO_SECONDS, sound: "off" }),
    // Где в описании тарифа ставка без звука.
    rateMarker: "sound=off): $",
  },
  "seedance-2.0-720p": {
    label: "Seedance 2.0 720p",
    endpoint: "bytedance/seedance-2.0/image-to-video",
    body: (imageUrl: string, prompt: string) => ({ image_url: imageUrl, prompt, duration: VIDEO_SECONDS, resolution: "720p", generate_audio: false }),
    rateMarker: "720p: $",
  },
} as const;

export type VideoModelId = keyof typeof VIDEO_MODELS;
export const VIDEO_MODEL_IDS = Object.keys(VIDEO_MODELS) as VideoModelId[];
export const DEFAULT_VIDEO_MODEL: VideoModelId = "kling-3.0-pro";

export function parseVideoModel(v: unknown): VideoModelId {
  return typeof v === "string" && v in VIDEO_MODELS ? (v as VideoModelId) : DEFAULT_VIDEO_MODEL;
}

// Ставка «$ за секунду» из описания тарифа Higgsfield.
export function rateFromTariff(tariff: string, marker: string): number | null {
  const at = tariff.indexOf(marker);
  if (at < 0) return null;
  const rate = parseFloat(tariff.slice(at + marker.length));
  return Number.isFinite(rate) ? rate : null;
}

// Оценка одного кадра. Цена зависит от числа референсов (+$0.01 за фото), но не от
// самих файлов — поэтому оценка идёт со ссылками-заглушками, без загрузки фото.
export async function estimateKeyframeUsd(prompt: string, referenceCount: number): Promise<number> {
  const refs = Array.from({ length: Math.min(referenceCount, MAX_REFERENCES) }, (_, i) => `https://example.com/reference-${i + 1}.jpg`);
  const r = await estimate(IMAGE_MODEL.endpoint, IMAGE_MODEL.body(prompt, refs));
  if ("usd" in r) return r.usd;
  throw new Error("Higgsfield не вернул цену кадра");
}

export async function estimateVideoUsd(model: VideoModelId, prompt: string): Promise<number> {
  const m = VIDEO_MODELS[model];
  const r = await estimate(m.endpoint, m.body("https://example.com/keyframe.jpg", prompt));
  if ("usd" in r) return r.usd;
  const rate = rateFromTariff(r.tariff, m.rateMarker);
  if (rate === null) throw new Error(`Не нашёл ставку в тарифе ${m.label}`);
  return Math.round(rate * VIDEO_SECONDS * 10_000) / 10_000;
}
