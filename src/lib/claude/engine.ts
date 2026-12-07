// Один ход чата с Claude по заказу: сообщение админа → ответ Claude (со стримингом)
// → при вызове update_scenes сохраняем сцены и продолжаем, пока Claude не закончит.
//
// Модуль без "server-only": клиенты базы (секретный ключ) и Anthropic передаются
// параметрами — так его можно проверить тестом с настоящим Claude (npm run test:claude).
// Вызывать ТОЛЬКО после requireAdmin() (route handler чата).
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { costUsd, parsePrices, type Prices } from "./pricing";
import { DEFAULT_SPEND_LIMIT_USD, spendLimitKey } from "@/lib/admin/settings";
import { planSceneUpdate, type SceneRow } from "./scenes-tool";
import { buildRequest, sceneCount, scenesSnapshot, type ContextPhoto, type OrderContext, type StoredMessage } from "./request";

type Admin = SupabaseClient<Database>;

// Чат доступен, пока заказ в работе: после оплаты и до доставки.
export const CHAT_STATUSES = ["paid", "scripting", "in_production"] as const;
// Сколько шагов «ответ → инструмент → ответ» за одно сообщение админа.
const MAX_STEPS = 6;
const LOCK_SECONDS = 300;
// Фото для Claude: длинная сторона до 1568 px — больше модель всё равно уменьшит сама.
const PHOTO_MAX_PX = 1568;

export type ChatEvent =
  | { type: "thinking" }
  | { type: "text"; text: string }
  | { type: "tool"; ok: boolean; summary: string }
  | { type: "limit"; spentUsd: number; limitUsd: number }
  | { type: "done"; spentUsd: number }
  | { type: "error"; code: "status" | "busy" | "empty" | "auth" | "rate" | "overloaded" | "refusal" | "truncated" | "prompt_mismatch" | "api" | "internal" };

// --- Расходы -------------------------------------------------------------------

export type Spend = {
  claudeUsd: number;
  higgsfieldUsd: number;
  totalUsd: number;
  limitUsd: number;
  extraUsd: number;
  // Есть сообщения модели без тарифа — их стоимость не учтена.
  unknownCost: boolean;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
};

export async function getSpend(admin: Admin, orderId: string): Promise<Spend> {
  const { data: order } = await admin.from("orders").select("duration_sec").eq("id", orderId).maybeSingle();
  const duration = order?.duration_sec ?? 0;
  const [msgs, state, limit] = await Promise.all([
    admin
      .from("ai_messages")
      .select("cost_usd, role, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens")
      .eq("order_id", orderId),
    admin.from("order_ai_state").select("spend_limit_extra_usd").eq("order_id", orderId).maybeSingle(),
    // Лимит — свой для длины ролика (Справочники).
    admin.from("settings").select("value").eq("key", spendLimitKey(duration)).maybeSingle(),
  ]);
  if (msgs.error) throw msgs.error;
  let claudeUsd = 0;
  let unknownCost = false;
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const m of msgs.data) {
    if (m.role !== "assistant") continue;
    if (m.cost_usd === null) unknownCost = true;
    else claudeUsd += Number(m.cost_usd);
    tokens.input += m.input_tokens;
    tokens.output += m.output_tokens;
    tokens.cacheRead += m.cache_read_tokens;
    tokens.cacheWrite += m.cache_write_tokens;
  }
  const base = typeof limit.data?.value === "number" ? limit.data.value : (DEFAULT_SPEND_LIMIT_USD[duration] ?? DEFAULT_SPEND_LIMIT_USD[60]);
  const extraUsd = Number(state.data?.spend_limit_extra_usd ?? 0);
  // Higgsfield появится в фазе 5.
  const higgsfieldUsd = 0;
  return {
    claudeUsd: round(claudeUsd),
    higgsfieldUsd,
    totalUsd: round(claudeUsd + higgsfieldUsd),
    limitUsd: base + extraUsd,
    extraUsd,
    unknownCost,
    tokens,
  };
}

const round = (n: number) => Math.round(n * 1_000_000) / 1_000_000;

// --- Контекст заказа ---------------------------------------------------------

async function loadPhoto(admin: Admin, path: string): Promise<ContextPhoto | null> {
  const { data, error } = await admin.storage.from("hero-photos").download(path);
  if (error || !data) {
    console.error("chat: photo download failed:", error?.message);
    return null;
  }
  const jpeg = await sharp(Buffer.from(await data.arrayBuffer()))
    .rotate() // учесть поворот из EXIF (фото с телефона)
    .resize({ width: PHOTO_MAX_PX, height: PHOTO_MAX_PX, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  return { mediaType: "image/jpeg", data: jpeg.toString("base64") };
}

export async function loadOrderContext(admin: Admin, orderId: string) {
  const { data: order, error } = await admin
    .from("orders")
    .select("id, number, status, occasion, occasion_other, story, duration_sec, voiceover, text_overlay, style_id")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw error;
  if (!order) return null;

  const [heroes, style, settings] = await Promise.all([
    admin
      .from("heroes")
      .select("id, name, age, role, hero_photos(storage_path, created_at)")
      .eq("order_id", orderId)
      .order("sort")
      .order("created_at"),
    order.style_id ? admin.from("styles").select("name, prompt_template").eq("id", order.style_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("settings").select("key, value").in("key", ["claude_system_prompt", "claude_prices_usd_per_mtok"]),
  ]);
  if (heroes.error) throw heroes.error;
  const setting = new Map((settings.data ?? []).map((r) => [r.key, r.value]));

  const heroCtx: OrderContext["heroes"] = [];
  for (const h of heroes.data) {
    // Фото по порядку загрузки — порядок не должен меняться между запросами.
    const paths = [...h.hero_photos].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.storage_path.localeCompare(b.storage_path));
    const photos: ContextPhoto[] = [];
    for (const p of paths) {
      const photo = await loadPhoto(admin, p.storage_path);
      if (photo) photos.push(photo);
    }
    heroCtx.push({ id: h.id, name: h.name, age: h.age, role: h.role, photos });
  }

  const ctx: OrderContext = {
    systemPrompt: typeof setting.get("claude_system_prompt") === "string" ? (setting.get("claude_system_prompt") as string) : "",
    styleName: style.data?.name ?? null,
    styleTemplate: style.data?.prompt_template ?? "",
    order,
    heroes: heroCtx,
  };
  return { order, ctx, prices: parsePrices(setting.get("claude_prices_usd_per_mtok")) };
}

async function loadScenes(admin: Admin, orderId: string) {
  const { data, error } = await admin
    .from("scenes")
    .select("number, description, prompt, voiceover_text, overlay_text, hero_ids, updated_by, updated_at")
    .eq("order_id", orderId)
    .order("number");
  if (error) throw error;
  return data;
}

// --- Промпт заказа -------------------------------------------------------------

export type PromptSnapshot = { systemPrompt: string; styleName: string | null; styleTemplate: string };

// Текущие Справочники для заказа: системный промпт и шаблон его стиля.
export async function currentPrompt(admin: Admin, orderId: string): Promise<PromptSnapshot | null> {
  const { data: order, error } = await admin.from("orders").select("style_id").eq("id", orderId).maybeSingle();
  if (error) throw error;
  if (!order) return null;
  const [style, setting] = await Promise.all([
    order.style_id ? admin.from("styles").select("name, prompt_template").eq("id", order.style_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("settings").select("value").eq("key", "claude_system_prompt").maybeSingle(),
  ]);
  return {
    systemPrompt: typeof setting.data?.value === "string" ? setting.data.value : "",
    styleName: style.data?.name ?? null,
    styleTemplate: style.data?.prompt_template ?? "",
  };
}

// Снимок промпта заказа (без создания) — для карточки.
export async function readPromptSnapshot(admin: Admin, orderId: string) {
  const { data, error } = await admin
    .from("order_ai_state")
    .select("system_prompt, style_name, style_template, prompt_snapshot_at")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.prompt_snapshot_at) return null;
  return {
    systemPrompt: data.system_prompt ?? "",
    styleName: data.style_name || null,
    styleTemplate: data.style_template ?? "",
    at: data.prompt_snapshot_at,
  };
}

export function samePrompt(a: PromptSnapshot, b: PromptSnapshot) {
  return a.systemPrompt === b.systemPrompt && (a.styleName ?? "") === (b.styleName ?? "") && a.styleTemplate === b.styleTemplate;
}

// --- Ход чата ----------------------------------------------------------------

export async function runChatTurn(opts: {
  admin: Admin;
  anthropic: Anthropic;
  model: string;
  orderId: string;
  actorId: string;
  text: string;
  emit: (e: ChatEvent) => void;
}): Promise<void> {
  const { admin, anthropic, model, orderId, actorId, emit } = opts;
  const text = opts.text.trim();
  if (!text) return emit({ type: "error", code: "empty" });

  const { data: status } = await admin.from("orders").select("status").eq("id", orderId).maybeSingle();
  if (!status || !(CHAT_STATUSES as readonly string[]).includes(status.status)) return emit({ type: "error", code: "status" });

  // Второй запрос по тому же заказу, пока Claude отвечает, перепутал бы переписку.
  const { data: locked, error: lockError } = await admin.rpc("acquire_chat_lock", { p_order_id: orderId, p_seconds: LOCK_SECONDS });
  if (lockError) throw lockError;
  if (!locked) return emit({ type: "error", code: "busy" });

  try {
    let spend = await getSpend(admin, orderId);
    if (spend.totalUsd >= spend.limitUsd) return emit({ type: "limit", spentUsd: spend.totalUsd, limitUsd: spend.limitUsd });

    const loaded = await loadOrderContext(admin, orderId);
    if (!loaded) return emit({ type: "error", code: "status" });
    const { ctx, prices } = loaded;
    const count = sceneCount(ctx.order.duration_sec);

    // Промпт и стиль — из снимка заказа (при первом сообщении снимок = текущие Справочники).
    const snap = await admin
      .rpc("ensure_prompt_snapshot", {
        p_order_id: orderId,
        p_system_prompt: ctx.systemPrompt,
        p_style_name: ctx.styleName ?? "",
        p_style_template: ctx.styleTemplate,
      })
      .single();
    if (snap.error) throw snap.error;
    ctx.systemPrompt = snap.data.system_prompt ?? "";
    ctx.styleName = snap.data.style_name || null;
    ctx.styleTemplate = snap.data.style_template ?? "";
    const cutoff = snap.data.thinking_cutoff_id;

    const history = await admin
      .from("ai_messages")
      .select("id, role, content, model, created_at")
      .eq("order_id", orderId)
      .order("id");
    if (history.error) throw history.error;
    const rows: StoredMessage[] = history.data.map((r) => ({
      role: r.role as StoredMessage["role"],
      content: JSON.parse(r.content) as Json,
      model: r.model,
      stripThinking: cutoff !== null && r.id <= cutoff,
    }));

    // Состояние сцен — в начало первого сообщения и после ручных правок админа.
    const scenes = await loadScenes(admin, orderId);
    const lastAt = history.data.at(-1)?.created_at;
    const editedByAdmin = scenes.some((s) => s.updated_by === "admin" && (!lastAt || s.updated_at > lastAt));
    const blocks: Anthropic.TextBlockParam[] = [];
    if (!rows.length || editedByAdmin) blocks.push({ type: "text", text: scenesSnapshot(scenes, ctx.heroes, count) });
    blocks.push({ type: "text", text });

    await insertMessages(admin, [
      { order_id: orderId, role: "user", content: JSON.stringify(blocks), display_text: text, author_id: actorId },
    ]);
    rows.push({ role: "user", content: blocks as unknown as Json, model: null });

    for (let step = 0; step < MAX_STEPS; step++) {
      const stream = anthropic.messages.stream(buildRequest(ctx, rows, model));
      for await (const event of stream) {
        if (event.type === "content_block_start" && event.content_block.type === "thinking") emit({ type: "thinking" });
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") emit({ type: "text", text: event.delta.text });
      }
      const msg = await stream.finalMessage();
      const cost = costUsd(msg.usage, msg.model, prices);
      const assistant = {
        order_id: orderId,
        role: "assistant",
        content: JSON.stringify(msg.content),
        display_text: msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n\n") || null,
        model: msg.model,
        input_tokens: msg.usage.input_tokens,
        output_tokens: msg.usage.output_tokens,
        cache_read_tokens: msg.usage.cache_read_input_tokens ?? 0,
        cache_write_tokens: msg.usage.cache_creation_input_tokens ?? 0,
        cost_usd: cost,
        author_id: actorId,
      };
      rows.push({ role: "assistant", content: msg.content as unknown as Json, model: msg.model });

      const toolUses = msg.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (!toolUses.length) {
        await insertMessages(admin, [assistant]);
        if (msg.stop_reason === "refusal") emit({ type: "error", code: "refusal" });
        break;
      }

      // На каждый вызов инструмента — ответ. Ответ Claude и результаты пишем
      // одной вставкой: вызов без результата сломал бы всю дальнейшую переписку.
      const truncated = msg.stop_reason === "max_tokens";
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const use of toolUses) {
        if (truncated) {
          results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: "Ответ обрезан по длине — инструмент не выполнен. Передай сцены частями." });
          continue;
        }
        const result = use.name === "update_scenes" ? await applyScenes(admin, orderId, use.input, ctx, count) : { ok: false, summary: `Нет инструмента ${use.name}.` };
        emit({ type: "tool", ok: result.ok, summary: result.summary });
        results.push({ type: "tool_result", tool_use_id: use.id, content: result.summary, ...(result.ok ? {} : { is_error: true }) });
      }
      await insertMessages(admin, [assistant, { order_id: orderId, role: "user", content: JSON.stringify(results), author_id: actorId }]);
      rows.push({ role: "user", content: results as unknown as Json, model: null });
      if (truncated) {
        emit({ type: "error", code: "truncated" });
        break;
      }

      spend = await getSpend(admin, orderId);
      if (spend.totalUsd >= spend.limitUsd) return emit({ type: "limit", spentUsd: spend.totalUsd, limitUsd: spend.limitUsd });
    }

    spend = await getSpend(admin, orderId);
    emit({ type: "done", spentUsd: spend.totalUsd });
  } catch (e) {
    emit({ type: "error", code: errorCode(e) });
    if (!(e instanceof Anthropic.APIError)) throw e;
    console.error(`chat: Anthropic API ${e.status}: ${e.message}`);
  } finally {
    await admin.rpc("release_chat_lock", { p_order_id: orderId });
  }
}

function errorCode(e: unknown): Extract<ChatEvent, { type: "error" }>["code"] {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "auth";
  if (e instanceof Anthropic.RateLimitError) return "rate";
  // Рассуждения в истории подписаны другим промптом — поможет «Обновить промпт до текущего».
  if (e instanceof Anthropic.BadRequestError && /bound to a different conversation/i.test(e.message)) return "prompt_mismatch";
  if (e instanceof Anthropic.APIError && (e.status === 529 || e.status === 503)) return "overloaded";
  if (e instanceof Anthropic.APIError) return "api";
  return "internal";
}

type MessageInsert = Database["public"]["Tables"]["ai_messages"]["Insert"];
async function insertMessages(admin: Admin, rows: MessageInsert[]) {
  // defaultToNull: false — у строк разный набор полей (ответ с токенами и результат
  // инструмента без них); без этой опции недостающие поля ушли бы как null, а не default.
  const { error } = await admin.from("ai_messages").insert(rows, { defaultToNull: false });
  if (error) throw error;
}

async function applyScenes(admin: Admin, orderId: string, input: unknown, ctx: OrderContext, count: number) {
  const existing = (await loadScenes(admin, orderId)) as SceneRow[];
  const plan = planSceneUpdate(input, { sceneCount: count, heroes: ctx.heroes, existing });
  if (!plan.ok) return { ok: false, summary: plan.error };
  const { error } = await admin
    .from("scenes")
    .upsert(plan.rows.map((r) => ({ ...r, order_id: orderId, updated_by: "claude" })), { onConflict: "order_id,number" });
  if (error) {
    console.error("chat: scenes upsert failed:", error.message);
    return { ok: false, summary: "Сцены не сохранились из-за ошибки базы. Попробуй ещё раз." };
  }
  return { ok: true, summary: plan.summary };
}

export type { Prices };
