// Инструмент update_scenes: Claude создаёт или переписывает сцены.
// Выполняется сразу (денег не тратит). Неверные данные возвращаются Claude
// как ошибка инструмента — он сам исправит и вызовет снова.
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export const MAX_SCENES = 12;

// Описание и схема одинаковы для всех заказов — чтобы не сбивать кэш.
export const updateScenesTool: Anthropic.Tool = {
  name: "update_scenes",
  description:
    "Создаёт или переписывает сцены фильма. Передавай только сцены, которые меняются; " +
    "у сцены можно передать только изменившиеся поля — остальные сохранятся. " +
    "Номер сцены — от 1 до количества сцен в данных заказа (длина ролика / 10 секунд). " +
    "Озвучку и текст поверх кадра пиши только в их полях, не внутри промпта. " +
    "Героев указывай именами точно как в данных заказа.",
  input_schema: {
    type: "object",
    properties: {
      scenes: {
        type: "array",
        minItems: 1,
        maxItems: MAX_SCENES,
        items: {
          type: "object",
          properties: {
            number: { type: "integer", minimum: 1, maximum: MAX_SCENES, description: "Номер сцены" },
            description: { type: "string", description: "Что происходит в сцене — для админа" },
            prompt: { type: "string", description: "Промпт для генерации кадра и видео" },
            voiceover: { type: "string", description: "Текст озвучки за кадром (пусто — без озвучки)" },
            overlay: { type: "string", description: "Текст поверх кадра (пусто — без текста)" },
            heroes: { type: "array", items: { type: "string" }, description: "Имена героев в кадре" },
          },
          required: ["number"],
          additionalProperties: false,
        },
      },
    },
    required: ["scenes"],
    additionalProperties: false,
  },
  eager_input_streaming: true,
};

const inputSchema = z.object({
  scenes: z
    .array(
      z.object({
        number: z.number().int(),
        description: z.string().max(4000).optional(),
        prompt: z.string().max(8000).optional(),
        voiceover: z.string().max(2000).optional(),
        overlay: z.string().max(500).optional(),
        heroes: z.array(z.string()).max(20).optional(),
      }),
    )
    .min(1)
    .max(MAX_SCENES),
});

export type SceneRow = {
  number: number;
  description: string;
  prompt: string;
  voiceover_text: string;
  overlay_text: string;
  hero_ids: string[];
};

export type SceneUpdate =
  | { ok: true; rows: SceneRow[]; summary: string }
  | { ok: false; error: string };

// Проверяет вход и сливает его с текущими сценами. Ничего не пишет в базу.
export function planSceneUpdate(
  input: unknown,
  ctx: { sceneCount: number; heroes: { id: string; name: string }[]; existing: SceneRow[] },
): SceneUpdate {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: `Неверный формат: ${parsed.error.issues[0]?.message ?? "проверь поля"}.` };

  const problems: string[] = [];
  const byName = new Map(ctx.heroes.map((h) => [h.name.trim().toLowerCase(), h.id]));
  const seen = new Set<number>();
  const rows: SceneRow[] = [];

  for (const s of parsed.data.scenes) {
    if (s.number < 1 || s.number > ctx.sceneCount) {
      problems.push(`сцена ${s.number}: в этом ролике сцены с 1 по ${ctx.sceneCount}`);
      continue;
    }
    if (seen.has(s.number)) {
      problems.push(`сцена ${s.number} передана дважды`);
      continue;
    }
    seen.add(s.number);
    const unknown = (s.heroes ?? []).filter((n) => !byName.has(n.trim().toLowerCase()));
    if (unknown.length) {
      problems.push(`сцена ${s.number}: нет героев с именами ${unknown.join(", ")} (есть: ${ctx.heroes.map((h) => h.name).join(", ")})`);
      continue;
    }
    const old = ctx.existing.find((e) => e.number === s.number);
    rows.push({
      number: s.number,
      description: s.description ?? old?.description ?? "",
      prompt: s.prompt ?? old?.prompt ?? "",
      voiceover_text: s.voiceover ?? old?.voiceover_text ?? "",
      overlay_text: s.overlay ?? old?.overlay_text ?? "",
      hero_ids: s.heroes ? [...new Set(s.heroes.map((n) => byName.get(n.trim().toLowerCase())!))] : (old?.hero_ids ?? []),
    });
  }

  // Всё или ничего: частично применённое обновление запутало бы Claude.
  if (problems.length) return { ok: false, error: `Сцены не сохранены. ${problems.join("; ")}.` };
  const numbers = rows.map((r) => r.number).sort((a, b) => a - b);
  return { ok: true, rows, summary: `Сохранено сцен: ${rows.length} (${numbers.join(", ")}) из ${ctx.sceneCount}.` };
}
