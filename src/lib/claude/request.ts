// Сборка запроса к Claude. У API нет памяти — каждый раз собираем заново:
//   tools    — update_scenes + инструменты генераций (одинаковы для всех заказов);
//   system   — системный промпт из справочника + шаблон стиля      [метка кэша 1];
//   messages — данные заказа и фото героев (первое сообщение)      [метка кэша 2],
//              затем переписка из ai_messages как есть              [авто-метка на конце].
//
// Кэш — совпадение начала запроса байт в байт. Поэтому здесь нет ничего
// меняющегося между запросами: ни времени, ни ссылок на фото (они подписаны
// и меняются каждый час — фото идут самими картинками), а история только
// дополняется и никогда не редактируется.
import type Anthropic from "@anthropic-ai/sdk";
import { t } from "@/content";
import { STORY_FIELDS, type Story } from "@/lib/orders/schema";
import { orderNumber } from "@/lib/orders/format";
import { updateScenesTool, type SceneRow } from "./scenes-tool";
import { generationTools } from "./generation-tools";
import type { Database, Json } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];

export const MAX_TOKENS = 32_000;

// Версия набора инструментов и инструкций «Как работать». Они — часть «подписи»
// рассуждений Claude: при смене версии старые рассуждения убираются из истории
// заказа (как при «Обновить промпт до текущего»). Менять при любой правке
// инструментов или текста «Как работать».
export const TOOLS_VERSION = "2026-12-08-generations";
const CACHE: Anthropic.CacheControlEphemeral = { type: "ephemeral" };

export type ContextPhoto = { mediaType: "image/jpeg"; data: string };

export type OrderContext = {
  systemPrompt: string;
  styleName: string | null;
  styleTemplate: string;
  order: {
    number: number;
    occasion: Enums["occasion"] | null;
    occasion_other: string | null;
    story: Json;
    duration_sec: number | null;
    voiceover: Enums["voiceover"];
    text_overlay: boolean;
  };
  heroes: { id: string; name: string; age: number | null; role: string; photos: ContextPhoto[] }[];
};

export type StoredMessage = {
  role: "user" | "assistant";
  content: Json;
  model: string | null;
  // Сообщение до «Обновить промпт до текущего»: его рассуждения подписаны старым
  // промптом — отправляем без них (см. миграцию prompt_snapshot).
  stripThinking?: boolean;
};

export function sceneCount(durationSec: number | null): number {
  return durationSec ? Math.round(durationSec / 10) : 0;
}

export function buildSystem(ctx: OrderContext): Anthropic.TextBlockParam[] {
  const style = ctx.styleTemplate.trim() || "(шаблон стиля пока не заполнен в справочнике)";
  const text = [
    ctx.systemPrompt.trim(),
    "",
    `## Стиль фильма: ${ctx.styleName ?? "не выбран"}`,
    style,
    "",
    "## Как работать",
    "Сцены сохраняй только инструментом update_scenes — админ видит их в редакторе сцен и может править руками.",
    "Если админ поправил сцены, перед его сообщением придёт их текущее состояние — опирайся на него.",
    "Кадры и видео предлагай инструментами generate_keyframe и generate_video, когда админ попросит. Они тратят деньги, поэтому запускает их только админ кнопкой в карточке; ты лишь предлагаешь, с оценкой стоимости.",
    "Видео делается только из кадра, который выбрал админ. Что готово и что выбрано — смотри get_generation_status.",
    "Отвечай админу по-русски, коротко и по делу.",
  ].join("\n");
  return [{ type: "text", text, cache_control: CACHE }];
}

function roleLabel(role: string) {
  return t.orders.role[role as keyof typeof t.orders.role] ?? role;
}

export function buildContextMessage(ctx: OrderContext): Anthropic.MessageParam {
  const o = ctx.order;
  const story = (o.story ?? {}) as Story;
  const n = sceneCount(o.duration_sec);
  const occasion = o.occasion ? t.orders.occasion[o.occasion] : "не указан";

  const lines = [
    `Данные заказа ${orderNumber(o.number)}.`,
    `Повод: ${occasion}${o.occasion === "other" && o.occasion_other ? ` — ${o.occasion_other}` : ""}.`,
    `Длина ролика: ${o.duration_sec ?? "?"} секунд — ${n} сцен по 10 секунд.`,
    `Озвучка: ${t.orders.voiceover[o.voiceover]}. Текст поверх кадра: ${o.text_overlay ? "да" : "нет"}.`,
    "",
    "История клиента:",
    // Порядок полей фиксированный (STORY_FIELDS) — чтобы текст не менялся от запроса к запросу.
    ...STORY_FIELDS.filter((f) => story[f]?.trim()).map((f) => `${t.wizard.story.fields[f].label} — ${story[f]!.trim()}`),
    "",
    "Герои:",
    ...ctx.heroes.map(
      (h, i) => `${i + 1}. ${h.name} — ${roleLabel(h.role)}${h.age !== null ? `, ${h.age} лет` : ""}. Фото: ${h.photos.length}.`,
    ),
    "",
    "Ниже фото героев. Опиши внешность каждого (волосы, глаза, черты лица, телосложение, одежда) и используй одно и то же описание во всех сценах.",
  ];

  const blocks: Anthropic.ContentBlockParam[] = [{ type: "text", text: lines.join("\n") }];
  for (const h of ctx.heroes) {
    if (!h.photos.length) continue;
    blocks.push({ type: "text", text: `Фото героя: ${h.name}` });
    for (const p of h.photos) {
      blocks.push({ type: "image", source: { type: "base64", media_type: p.mediaType, data: p.data } });
    }
  }
  // Метка кэша — на последнем блоке неизменной части.
  const last = blocks[blocks.length - 1];
  blocks[blocks.length - 1] = { ...last, cache_control: CACHE } as Anthropic.ContentBlockParam;
  return { role: "user", content: blocks };
}

// Блоки рассуждений привязаны к модели и к системному промпту, с которыми созданы.
// Сообщения другой модели и сообщения до смены промпта отдаём без них — иначе API
// отклонит запрос. Отрезаются всегда одни и те же сообщения (начало переписки),
// так что история между запросами не меняется и кэш работает.
export function buildHistory(rows: StoredMessage[], model: string): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  for (const r of rows) {
    let content = r.content as unknown as Anthropic.ContentBlockParam[];
    if (r.role === "assistant" && (r.stripThinking || (r.model && r.model !== model))) {
      content = content.filter((b) => b.type !== "thinking" && b.type !== "redacted_thinking");
      if (!content.length) continue;
    }
    out.push({ role: r.role, content });
  }
  return out;
}

export function buildRequest(ctx: OrderContext, rows: StoredMessage[], model: string): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model,
    max_tokens: MAX_TOKENS,
    tools: [updateScenesTool, ...generationTools],
    system: buildSystem(ctx),
    messages: [buildContextMessage(ctx), ...buildHistory(rows, model)],
    // Авто-метка: кэширует растущую переписку, сдвигаясь к концу с каждым сообщением.
    cache_control: CACHE,
  };
}

// Текущие сцены — добавляются к сообщению админа, если он правил их руками.
export function scenesSnapshot(scenes: SceneRow[], heroes: { id: string; name: string }[], count: number): string {
  const name = new Map(heroes.map((h) => [h.id, h.name]));
  if (!scenes.length) return `[Сцен пока нет. Нужно ${count}.]`;
  const parts = [...scenes]
    .sort((a, b) => a.number - b.number)
    .map((s) =>
      [
        `Сцена ${s.number}${s.hero_ids.length ? ` (герои: ${s.hero_ids.map((id) => name.get(id) ?? "?").join(", ")})` : ""}:`,
        `  Описание: ${s.description || "—"}`,
        `  Промпт: ${s.prompt || "—"}`,
        `  Озвучка: ${s.voiceover_text || "—"}`,
        `  Текст поверх кадра: ${s.overlay_text || "—"}`,
      ].join("\n"),
    );
  return `[Текущие сцены после правок админа — ${scenes.length} из ${count}]\n${parts.join("\n")}`;
}
