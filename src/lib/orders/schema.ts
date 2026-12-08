// Правила проверки шагов мастера. Одни и те же — на сервере (обязательно)
// и в браузере (для подсказок). Значения enum совпадают с типами в базе.
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];

export const OCCASIONS = ["birthday", "anniversary", "wedding", "family", "other"] as const satisfies readonly Enums["occasion"][];
export const HERO_ROLES = ["me", "partner", "child", "parent", "grandparent", "sibling", "friend", "pet", "other"] as const satisfies readonly Enums["hero_role"][];
export const VOICEOVERS = ["none", "ru", "kk"] as const satisfies readonly Enums["voiceover"][];
export const DURATIONS = [30, 60, 120] as const;
export const SCENE_SECONDS = 10;

export const STORY_FIELDS = ["met", "moments", "places", "details", "jokes", "free"] as const;
export type StoryField = (typeof STORY_FIELDS)[number];
export type Story = Partial<Record<StoryField, string>>;

export const STORY_MIN_TOTAL = 100;
export const STORY_MAX_FIELD = 5000;

// Минимум — 1 фото; рекомендуем 2–5 (с 2–3 фото герой получается похожее).
export const PHOTOS_MIN = 1;
export const PHOTOS_MAX = 5;
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const text = (max: number) => z.string().trim().max(max);

export const occasionSchema = z
  .object({
    occasion: z.enum(OCCASIONS, { error: "choose" }),
    occasion_other: text(200).optional().default(""),
  })
  .refine((v) => v.occasion !== "other" || v.occasion_other.length > 0, {
    path: ["occasion_other"],
    error: "required",
  });

export const storySchema = z
  .object(Object.fromEntries(STORY_FIELDS.map((f) => [f, text(STORY_MAX_FIELD).optional().default("")])) as Record<StoryField, z.ZodDefault<z.ZodOptional<z.ZodString>>>)
  .refine((s) => Object.values(s).join("").replace(/\s/g, "").length >= STORY_MIN_TOTAL, {
    path: ["free"],
    error: "too_short",
  });

export const heroSchema = z.object({
  name: z.string().trim().min(1, { error: "required" }).max(80),
  age: z.coerce.number({ error: "required" }).int().min(0).max(150),
  role: z.enum(HERO_ROLES, { error: "choose" }),
});

export const styleSchema = z.object({ style_id: z.uuid({ error: "choose" }) });

export const durationSchema = z.object({
  duration_sec: z.coerce.number().refine((n) => (DURATIONS as readonly number[]).includes(n), { error: "choose" }),
});

export const voiceSchema = z.object({
  voiceover: z.enum(VOICEOVERS, { error: "choose" }),
  text_overlay: z.enum(["yes", "no"], { error: "choose" }).transform((v) => v === "yes"),
});

// Контакты. Те же правила формата — в базе (check-ограничения orders).
export const PHONE_RE = /^\+7\d{10}$/;
export const TELEGRAM_RE = /^@[A-Za-z][A-Za-z0-9_]{4,31}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// «8 701 123-45-67», «+7 (701) 1234567», «77011234567» → «+77011234567».
export function normalizePhone(raw: string): string {
  const s = raw.replace(/[\s()\-]/g, "");
  if (/^8\d{10}$/.test(s)) return `+7${s.slice(1)}`;
  if (/^7\d{10}$/.test(s)) return `+${s}`;
  return s;
}

// «username», «t.me/username», «@username» → «@username».
export function normalizeTelegram(raw: string): string {
  const s = raw.trim().replace(/^(https?:\/\/)?t\.me\//i, "");
  return s && !s.startsWith("@") ? `@${s}` : s;
}

const optional = (max: number) => z.string().trim().max(max).optional().default("");

export const contactsSchema = z
  .object({
    contact_name: z.string().trim().min(1, { error: "required" }).max(80),
    contact_phone: optional(32)
      .transform(normalizePhone)
      .refine((v) => v === "" || PHONE_RE.test(v), { error: "phone" }),
    contact_telegram: optional(64)
      .transform(normalizeTelegram)
      .refine((v) => v === "" || TELEGRAM_RE.test(v), { error: "telegram" }),
    contact_email: optional(254)
      .transform((v) => v.toLowerCase())
      .refine((v) => v === "" || EMAIL_RE.test(v), { error: "email" }),
  })
  .refine((v) => v.contact_phone !== "" || v.contact_telegram !== "", { path: ["contact_phone"], error: "phoneOrTelegram" })
  .transform((v) => ({
    contact_name: v.contact_name,
    contact_phone: v.contact_phone || null,
    contact_telegram: v.contact_telegram || null,
    contact_email: v.contact_email || null,
  }));

export const consentSchema = z.object({
  consent_data: z.literal("on", { error: "required" }),
  consent_showcase: z.literal("on").optional(),
});

// Поля формы → коды ошибок ("required", "choose", "too_short"…).
export type FieldErrors = Record<string, string>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message || "invalid";
  }
  return out;
}
