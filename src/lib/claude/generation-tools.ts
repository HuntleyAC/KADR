// Инструменты генераций Higgsfield для Claude (фаза 5).
// estimate_generation и get_generation_status выполняются сразу.
// generate_keyframe и generate_video денег НЕ тратят: создают предложение, а запускает
// генерацию только админ кнопкой «Сгенерировать» в карточке заказа (SPEC, раздел 7).
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { MAX_SCENES } from "./scenes-tool";

const scene = { type: "integer", minimum: 1, maximum: MAX_SCENES, description: "Номер сцены" } as const;
const count = { type: "integer", minimum: 1, maximum: 8, description: "Сколько вариантов (по умолчанию — из настроек заказа)" } as const;

// Описания и схемы одинаковы для всех заказов — чтобы не сбивать кэш.
export const generationTools: Anthropic.Tool[] = [
  {
    name: "estimate_generation",
    description:
      "Спрашивает у Higgsfield стоимость генерации до запуска. kind=keyframe — кадры сцены по её промпту " +
      "(фото героев сцены идут референсами), kind=video — видео 10 с из выбранного кадра. Денег не тратит.",
    input_schema: {
      type: "object",
      properties: { scene, kind: { type: "string", enum: ["keyframe", "video"] }, count },
      required: ["scene", "kind"],
      additionalProperties: false,
    },
  },
  {
    name: "generate_keyframe",
    description:
      "Предлагает сгенерировать варианты кадра сцены по её промпту; фото героев сцены идут референсами, " +
      "чтобы лица совпадали. Генерацию запускает админ кнопкой — до этого денег не тратится. " +
      "Сначала сохрани промпт сцены через update_scenes.",
    input_schema: { type: "object", properties: { scene, count }, required: ["scene"], additionalProperties: false },
  },
  {
    name: "generate_video",
    description:
      "Предлагает анимировать выбранный админом кадр сцены в видео на 10 секунд. motion_prompt — по-английски: " +
      "движение героев и камеры (например, slow push-in towards the face). Генерацию запускает админ кнопкой.",
    input_schema: {
      type: "object",
      properties: { scene, count, motion_prompt: { type: "string", description: "Движение в кадре и камеры, по-английски" } },
      required: ["scene", "motion_prompt"],
      additionalProperties: false,
    },
  },
  {
    name: "get_generation_status",
    description: "Показывает генерации заказа: что предложено, что идёт, что готово, что выбрал админ, ошибки и стоимость.",
    input_schema: { type: "object", properties: { scene }, additionalProperties: false },
  },
];

export const GENERATION_TOOL_NAMES = generationTools.map((t) => t.name);

export const estimateInput = z.object({ scene: z.number().int().min(1), kind: z.enum(["keyframe", "video"]), count: z.number().int().min(1).max(8).optional() });
export const keyframeInput = z.object({ scene: z.number().int().min(1), count: z.number().int().min(1).max(8).optional() });
export const videoInput = z.object({
  scene: z.number().int().min(1),
  count: z.number().int().min(1).max(8).optional(),
  motion_prompt: z.string().trim().min(1).max(2500),
});
export const statusInput = z.object({ scene: z.number().int().min(1).optional() });
