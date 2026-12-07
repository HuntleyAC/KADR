// Настройки из таблицы settings: ключи, правила проверки и разбор значений.
// Без зависимостей от Next.js — чтобы тестировать.
import { z } from "zod";
import { DEFAULT_VIDEO_MODEL, parseVideoModel, VIDEO_MODEL_IDS } from "@/lib/higgsfield/models";

export const kaspiSchema = z.object({
  recipient: z.string().trim().max(120),
  phone: z.string().trim().max(40),
  note: z.string().trim().max(300),
});

const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number().pipe(schema).nullable());

const limitUsd = () => z.coerce.number({ error: "invalid" }).positive({ error: "invalid" }).max(10000, { error: "invalid" });

// Лимит расходов на заказ ($) — свой для каждой длины ролика; ключ в settings: order_spend_limit_usd_<секунды>.
export const DEFAULT_SPEND_LIMIT_USD: Record<number, number> = { 30: 10, 60: 18, 120: 35 };
export const spendLimitKey = (durationSec: number) => `order_spend_limit_usd_${durationSec}`;

export const paramsSchema = z.object({
  usd_kzt_rate: optionalNumber(z.number({ error: "invalid" }).positive({ error: "invalid" }).max(100000)),
  default_keyframe_variants: z.coerce.number({ error: "invalid" }).int({ error: "invalid" }).min(1, { error: "invalid" }).max(10, { error: "invalid" }),
  default_video_takes: z.coerce.number({ error: "invalid" }).int({ error: "invalid" }).min(1, { error: "invalid" }).max(10, { error: "invalid" }),
  order_spend_limit_usd_30: limitUsd(),
  order_spend_limit_usd_60: limitUsd(),
  order_spend_limit_usd_120: limitUsd(),
  higgsfield_video_model: z.enum(VIDEO_MODEL_IDS as [string, ...string[]], { error: "invalid" }).default(DEFAULT_VIDEO_MODEL),
  turnaround_text: z.string().trim().min(1, { error: "required" }).max(100),
  photo_retention_days: z.coerce.number({ error: "invalid" }).int({ error: "invalid" }).min(1, { error: "invalid" }).max(365, { error: "invalid" }),
});

export const systemPromptSchema = z.object({
  claude_system_prompt: z.string().trim().min(1, { error: "required" }).max(50000),
});

export const pricesSchema = z.object({
  price_30: z.coerce.number({ error: "invalid" }).int({ error: "invalid" }).min(0, { error: "invalid" }).max(100_000_000),
  price_60: z.coerce.number({ error: "invalid" }).int({ error: "invalid" }).min(0, { error: "invalid" }).max(100_000_000),
  price_120: z.coerce.number({ error: "invalid" }).int({ error: "invalid" }).min(0, { error: "invalid" }).max(100_000_000),
});

export const styleSchema = z.object({
  name: z.string().trim().min(1, { error: "required" }).max(80),
  description: z.string().trim().max(300),
  prompt_template: z.string().trim().max(20000),
  sort: z.coerce.number({ error: "invalid" }).int({ error: "invalid" }).min(0).max(1000),
  is_active: z.literal("on").optional().transform((v) => v === "on"),
});

export type Kaspi = z.infer<typeof kaspiSchema>;
export type Params = z.infer<typeof paramsSchema>;

export type AdminSettings = Params & { kaspi: Kaspi; claude_system_prompt: string };

// Значения из базы (jsonb) → настройки с безопасными значениями по умолчанию.
export function readSettings(rows: { key: string; value: unknown }[]): AdminSettings {
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: string, d: number) => (typeof m.get(k) === "number" ? (m.get(k) as number) : d);
  const str = (k: string, d: string) => (typeof m.get(k) === "string" ? (m.get(k) as string) : d);
  const kaspi = kaspiSchema.safeParse(m.get("kaspi"));
  return {
    kaspi: kaspi.success ? kaspi.data : { recipient: "", phone: "", note: "" },
    usd_kzt_rate: typeof m.get("usd_kzt_rate") === "number" ? (m.get("usd_kzt_rate") as number) : null,
    default_keyframe_variants: num("default_keyframe_variants", 4),
    default_video_takes: num("default_video_takes", 2),
    order_spend_limit_usd_30: num(spendLimitKey(30), DEFAULT_SPEND_LIMIT_USD[30]),
    order_spend_limit_usd_60: num(spendLimitKey(60), DEFAULT_SPEND_LIMIT_USD[60]),
    order_spend_limit_usd_120: num(spendLimitKey(120), DEFAULT_SPEND_LIMIT_USD[120]),
    higgsfield_video_model: parseVideoModel(m.get("higgsfield_video_model")),
    turnaround_text: str("turnaround_text", ""),
    photo_retention_days: num("photo_retention_days", 30),
    claude_system_prompt: str("claude_system_prompt", ""),
  };
}
