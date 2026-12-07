/**
 * Чат с Claude и сцены — на настоящем Supabase, с подставным клиентом Anthropic
 * (настоящий Claude здесь не вызывается и денег не тратит; он — в npm run test:claude).
 * Проверяет: доступ к новым таблицам, блокировку, лимит, цикл «ответ → update_scenes
 * → ответ», что сохраняется в базу и что уходит в запрос.
 * Запуск: npm run test:rls
 */
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, makePaidOrder, testUsers, type TestUser } from "./helpers";
import { currentPrompt, getSpend, runChatTurn, type ChatEvent } from "@/lib/claude/engine";
import { TOOLS_VERSION } from "@/lib/claude/request";

const users = testUsers("chat-test");
let C: TestUser;
const MODEL = "claude-opus-5-5";

type Reply = { content: Anthropic.ContentBlock[]; stop_reason: Anthropic.StopReason; usage?: Partial<Anthropic.Usage> };

// Подставной Claude: отдаёт ответы по очереди и запоминает запросы.
function fakeClaude(replies: Reply[]) {
  const requests: Anthropic.MessageCreateParams[] = [];
  const client = {
    messages: {
      stream(params: Anthropic.MessageCreateParams) {
        requests.push(structuredClone(params));
        const reply = replies.shift();
        if (!reply) throw new Error("fakeClaude: ответы закончились");
        const message = {
          id: `msg_${requests.length}`,
          type: "message",
          role: "assistant",
          model: MODEL,
          content: reply.content,
          stop_reason: reply.stop_reason,
          stop_sequence: null,
          usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...reply.usage },
        };
        return {
          async *[Symbol.asyncIterator]() {
            for (const b of reply.content) {
              if (b.type === "thinking") yield { type: "content_block_start", index: 0, content_block: b };
              if (b.type === "text") yield { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: b.text } };
            }
          },
          finalMessage: async () => message,
        };
      },
    },
  } as unknown as Anthropic;
  return { client, requests };
}

const text = (t: string) => ({ type: "text", text: t, citations: null }) as Anthropic.TextBlock;
const thinking = { type: "thinking", thinking: "", signature: "sig-1" } as Anthropic.ThinkingBlock;
const toolUse = (input: unknown, id = "toolu_1") => ({ type: "tool_use", id, name: "update_scenes", input }) as Anthropic.ToolUseBlock;

async function turn(orderId: string, claude: ReturnType<typeof fakeClaude>, message: string) {
  const events: ChatEvent[] = [];
  await runChatTurn({ admin, anthropic: claude.client, model: MODEL, orderId, actorId: C.id, text: message, emit: (e) => events.push(e) });
  return events;
}

beforeAll(async () => {
  await users.cleanupStale();
  C = await users.make("c");
});

afterAll(async () => {
  await users.cleanup();
});

describe("доступ к чату и сценам", () => {
  it("клиент и гость не видят и не пишут сцены, переписку и служебное состояние", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    await admin.from("scenes").insert({ order_id: orderId, number: 1, description: "секрет", updated_by: "admin" });
    for (const db of [C.db, anon]) {
      for (const table of ["scenes", "ai_messages", "order_ai_state"] as const) {
        const read = await db.from(table).select("*");
        expect(read.data ?? [], table).toEqual([]);
      }
      const write = await db.from("scenes").insert({ order_id: orderId, number: 2, updated_by: "admin" });
      expect(write.error).not.toBeNull();
      for (const fn of ["acquire_chat_lock", "raise_spend_limit"] as const) {
        const args = fn === "acquire_chat_lock" ? { p_order_id: orderId, p_seconds: 1 } : { p_order_id: orderId, p_extra_usd: 100, p_actor: C.id, p_comment: "x" };
        const r = await db.rpc(fn, args as never);
        expect(r.error, fn).not.toBeNull();
      }
    }
  });
});

describe("блокировка и лимит", () => {
  it("второй запрос, пока первый отвечает, получает «занято»; после освобождения — снова можно", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    expect((await admin.rpc("acquire_chat_lock", { p_order_id: orderId, p_seconds: 60 })).data).toBe(true);
    expect((await admin.rpc("acquire_chat_lock", { p_order_id: orderId, p_seconds: 60 })).data).toBe(false);
    const claude = fakeClaude([]);
    expect(await turn(orderId, claude, "Привет")).toEqual([{ type: "error", code: "busy" }]);
    expect(claude.requests).toHaveLength(0);
    await admin.rpc("release_chat_lock", { p_order_id: orderId });
    expect((await admin.rpc("acquire_chat_lock", { p_order_id: orderId, p_seconds: 60 })).data).toBe(true);
  });

  it("лимит исчерпан — Claude не вызывается; «продолжить сверх лимита» добавляет лимит и пишет журнал", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    // Ролик 60 с — лимит $18 (Справочники: свой лимит для каждой длины).
    await admin.from("ai_messages").insert({ order_id: orderId, role: "assistant", content: "[]", cost_usd: 20, model: MODEL });
    const claude = fakeClaude([]);
    const events = await turn(orderId, claude, "Привет");
    expect(events).toEqual([{ type: "limit", spentUsd: 20, limitUsd: 18 }]);
    expect(claude.requests).toHaveLength(0);

    const raised = await admin.rpc("raise_spend_limit", { p_order_id: orderId, p_extra_usd: 25, p_actor: C.id, p_comment: "сверх лимита" });
    expect(raised.data).toBe(25);
    expect((await getSpend(admin, orderId)).limitUsd).toBe(43);
    // У ролика 30 с лимит свой — $10.
    await admin.from("orders").update({ duration_sec: 30 }).eq("id", orderId);
    expect((await getSpend(admin, orderId)).limitUsd).toBe(35);
    const { data: ev } = await admin.from("order_events").select("from_status, to_status, comment").eq("order_id", orderId).order("created_at");
    expect(ev?.at(-1)).toEqual({ from_status: "paid", to_status: "paid", comment: "сверх лимита" });
    // Лок после отказа по лимиту освобождён.
    expect((await admin.rpc("acquire_chat_lock", { p_order_id: orderId, p_seconds: 1 })).data).toBe(true);
  });

  it("чат только для заказа в работе", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    await admin.rpc("transition_order", { p_order_id: orderId, p_to: "cancelled", p_actor: C.id });
    expect(await turn(orderId, fakeClaude([]), "Привет")).toEqual([{ type: "error", code: "status" }]);
  });
});

describe("ход чата", () => {
  it("Claude пишет сцены инструментом, сервер сохраняет их и продолжает до конца ответа", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    const claude = fakeClaude([
      {
        content: [thinking, text("Предлагаю начать с катка."), toolUse({ scenes: [{ number: 1, description: "Каток", prompt: "ice rink", heroes: ["Асель"] }] })],
        stop_reason: "tool_use",
        usage: { input_tokens: 2000, output_tokens: 1000, cache_creation_input_tokens: 4000 },
      },
      { content: [text("Сцена 1 готова.")], stop_reason: "end_turn", usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 6000 } },
    ]);
    const events = await turn(orderId, claude, "Предложи сценарий");

    expect(events.map((e) => e.type)).toEqual(["thinking", "text", "tool", "text", "done"]);
    expect(events[2]).toEqual({ type: "tool", ok: true, summary: "Сохранено сцен: 1 (1) из 6." });

    const { data: scene } = await admin.from("scenes").select("description, prompt, hero_ids, updated_by").eq("order_id", orderId).single();
    expect(scene).toMatchObject({ description: "Каток", prompt: "ice rink", updated_by: "claude" });
    expect(scene?.hero_ids).toHaveLength(1);

    // В базе: сообщение админа, ответ с вызовом, результат инструмента, финальный ответ.
    const { data: rows } = await admin.from("ai_messages").select("role, display_text, cost_usd, content").eq("order_id", orderId).order("id");
    expect(rows?.map((r) => [r.role, r.display_text])).toEqual([
      ["user", "Предложи сценарий"],
      ["assistant", "Предлагаю начать с катка."],
      ["user", null],
      ["assistant", "Сцена 1 готова."],
    ]);
    // Блок рассуждений с подписью сохранён как есть — иначе следующий запрос отклонят.
    expect(rows?.[1].content).toContain("sig-1");
    // 2000×4 + 1000×20 + 4000×5 = 48000 → $0.048; 100×4 + 50×20 + 6000×0.2 = 2600 → $0.0026
    expect(rows?.map((r) => r.cost_usd)).toEqual([null, 0.048, null, 0.0026]);
    expect((await getSpend(admin, orderId)).claudeUsd).toBeCloseTo(0.0506, 6);

    // Первое сообщение несёт состояние сцен; второй запрос — с результатом инструмента.
    const first = claude.requests[0].messages.at(-1)!.content as { text: string }[];
    expect(first.map((b) => b.text)).toEqual(["[Сцен пока нет. Нужно 6.]", "Предложи сценарий"]);
    const second = claude.requests[1].messages.at(-1)!.content as { type: string; tool_use_id: string }[];
    expect(second[0]).toMatchObject({ type: "tool_result", tool_use_id: "toolu_1" });
    // Фото героя ушло картинкой, уменьшенной в JPEG.
    const context = JSON.stringify(claude.requests[0].messages[0]);
    expect(context).toContain('"media_type":"image/jpeg"');
  });

  it("ошибка в сценах возвращается Claude как ошибка инструмента; ручная правка видна в следующем сообщении", async () => {
    const { orderId, heroId } = await makePaidOrder(C, { photos: 1 });
    const claude = fakeClaude([
      { content: [toolUse({ scenes: [{ number: 9, description: "лишняя" }] }, "toolu_bad")], stop_reason: "tool_use" },
      { content: [text("Исправлю.")], stop_reason: "end_turn" },
      { content: [text("Вижу вашу правку.")], stop_reason: "end_turn" },
    ]);
    const events = await turn(orderId, claude, "Сцены");
    expect(events.find((e) => e.type === "tool")).toMatchObject({ ok: false });
    const result = (claude.requests[1].messages.at(-1)!.content as { is_error?: boolean; content: string }[])[0];
    expect(result.is_error).toBe(true);
    expect(result.content).toContain("в этом ролике сцены с 1 по 6");
    expect((await admin.from("scenes").select("id").eq("order_id", orderId)).data).toEqual([]);

    // Админ поправил сцену руками — снимок уходит со следующим сообщением.
    await new Promise((r) => setTimeout(r, 20));
    await admin.from("scenes").insert({ order_id: orderId, number: 2, description: "Предложение на льду", hero_ids: [heroId!], updated_by: "admin" });
    await turn(orderId, claude, "Посмотри правку");
    const last = claude.requests[2].messages.at(-1)!.content as { text: string }[];
    expect(last[0].text).toContain("Сцена 2 (герои: Асель)");
    expect(last[0].text).toContain("Предложение на льду");
    expect(last[1].text).toBe("Посмотри правку");

    // Переписка только дополняется: прошлые сообщения ушли в третий запрос без изменений.
    const strip = (v: unknown) => JSON.stringify(v, (k, val) => (k === "cache_control" ? undefined : val));
    expect(strip(claude.requests[2].messages.slice(0, claude.requests[1].messages.length))).toBe(strip(claude.requests[1].messages));
  });
});

describe("снимок промпта заказа", () => {
  const systemOf = (r: Anthropic.MessageCreateParams) => (r.system as { text: string }[]).map((b) => b.text).join("\n");
  const thinkingIn = (r: Anthropic.MessageCreateParams) =>
    r.messages.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((b) => b.type === "thinking").map((b) => (b as { signature: string }).signature);
  const answer = (sig: string, t: string): Reply => ({ content: [{ ...thinking, signature: sig }, text(t)], stop_reason: "end_turn" });

  it("смена Справочников не влияет на начатый чат; «Обновить промпт» переводит на текущий и убирает старые рассуждения", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    const claude = fakeClaude([answer("sig-a1", "Первый"), answer("sig-a2", "Второй"), answer("sig-b1", "Третий"), answer("sig-b2", "Четвёртый")]);

    await turn(orderId, claude, "Привет");
    const current = (await currentPrompt(admin, orderId))!;
    // Снимок сделан при первом сообщении — из текущих Справочников.
    const { data: state } = await admin.from("order_ai_state").select("system_prompt, prompt_snapshot_at, thinking_cutoff_id").eq("order_id", orderId).single();
    expect(state).toMatchObject({ system_prompt: current.systemPrompt, thinking_cutoff_id: null });
    expect(state!.prompt_snapshot_at).not.toBeNull();

    // Справочники «изменились» (снимок заказа ≠ текущий промпт): чат продолжает работать на снимке.
    await admin.from("order_ai_state").update({ system_prompt: "СТАРЫЙ ПРОМПТ ЗАКАЗА" }).eq("order_id", orderId);
    await turn(orderId, claude, "Продолжим");
    expect(systemOf(claude.requests[1])).toContain("СТАРЫЙ ПРОМПТ ЗАКАЗА");
    expect(thinkingIn(claude.requests[1])).toEqual(["sig-a1"]);

    // «Обновить промпт до текущего»: снимок ← Справочники, запись в журнал; повтор ничего не делает.
    const args = {
      p_order_id: orderId,
      p_system_prompt: current.systemPrompt,
      p_style_name: current.styleName ?? "",
      p_style_template: current.styleTemplate,
      p_actor: C.id,
      p_comment: "Промпт обновлён",
    };
    expect((await admin.rpc("refresh_prompt_snapshot", args)).data).toBe(true);
    expect((await admin.rpc("refresh_prompt_snapshot", args)).data).toBe(false);
    const { data: ev } = await admin.from("order_events").select("from_status, to_status, comment").eq("order_id", orderId).eq("comment", "Промпт обновлён");
    expect(ev).toEqual([{ from_status: "paid", to_status: "paid", comment: "Промпт обновлён" }]);

    // Дальше — текущий промпт, и ни одного рассуждения, подписанного старым.
    await turn(orderId, claude, "Новый промпт");
    expect(systemOf(claude.requests[2])).not.toContain("СТАРЫЙ ПРОМПТ ЗАКАЗА");
    expect(thinkingIn(claude.requests[2])).toEqual([]);
    // Следующий запрос: новые рассуждения на месте, а история до них — та же, что в прошлом запросе (кэш не сбрасывается).
    await turn(orderId, claude, "Ещё");
    expect(thinkingIn(claude.requests[3])).toEqual(["sig-b1"]);
    const strip = (v: unknown) => JSON.stringify(v, (k, val) => (k === "cache_control" ? undefined : val));
    expect(strip(claude.requests[3].messages.slice(0, claude.requests[2].messages.length))).toBe(strip(claude.requests[2].messages));
    expect(strip(claude.requests[3].system)).toBe(strip(claude.requests[2].system));
  });

  it("переписка, начатая до снимков: первый ход запоминает текущий промпт и отправляет старые сообщения без рассуждений", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    await admin.from("ai_messages").insert([
      { order_id: orderId, role: "user", content: JSON.stringify([{ type: "text", text: "Старое" }]), display_text: "Старое" },
      { order_id: orderId, role: "assistant", content: JSON.stringify([{ ...thinking, signature: "sig-old" }, text("Старый ответ")]), model: MODEL, cost_usd: 0 },
    ], { defaultToNull: false });
    const claude = fakeClaude([answer("sig-new", "Новый ответ")]);
    const events = await turn(orderId, claude, "Новое");
    expect(events.filter((e) => e.type === "error")).toEqual([]);
    expect(thinkingIn(claude.requests[0])).toEqual([]);
    expect(JSON.stringify(claude.requests[0].messages)).toContain("Старый ответ");
  });

  it("400 «bound to a different conversation» — понятная ошибка с подсказкой про кнопку", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    const failing = {
      messages: {
        stream() {
          throw new Anthropic.BadRequestError(
            400,
            {
              type: "error",
              error: {
                type: "invalid_request_error",
                message: "messages.2.content.0: Invalid `signature` in `thinking` block. The block is bound to a different conversation.",
              },
            },
            undefined,
            new Headers(),
          );
        },
      },
    } as unknown as Anthropic;
    const events: ChatEvent[] = [];
    await runChatTurn({ admin, anthropic: failing, model: MODEL, orderId, actorId: C.id, text: "Привет", emit: (e) => events.push(e) });
    expect(events).toEqual([{ type: "error", code: "prompt_mismatch" }]);
  });

  it("смена набора инструментов (TOOLS_VERSION) убирает рассуждения, подписанные со старыми инструментами", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    await turn(orderId, fakeClaude([answer("sig-a", "Первый")]), "Раз");
    const { data: fresh } = await admin.from("order_ai_state").select("tools_version, thinking_cutoff_id").eq("order_id", orderId).single();
    expect(fresh).toEqual({ tools_version: TOOLS_VERSION, thinking_cutoff_id: null });

    // Заказ начат со старым набором инструментов.
    await admin.from("order_ai_state").update({ tools_version: "old" }).eq("order_id", orderId);
    const second = fakeClaude([answer("sig-b", "Второй")]);
    await turn(orderId, second, "Два");
    expect(thinkingIn(second.requests[0])).toEqual([]);
    const { data: state } = await admin.from("order_ai_state").select("tools_version, thinking_cutoff_id").eq("order_id", orderId).single();
    expect(state?.tools_version).toBe(TOOLS_VERSION);
    expect(state?.thinking_cutoff_id).not.toBeNull();

    // Дальше версия та же — новые рассуждения остаются в истории.
    const third = fakeClaude([answer("sig-c", "Третий")]);
    await turn(orderId, third, "Три");
    expect(thinkingIn(third.requests[0])).toEqual(["sig-b"]);
  });
});

describe("инструменты генераций в чате", () => {
  it("статус, неверная сцена и кадр без промпта сцены — без обращения к Higgsfield", async () => {
    const { orderId } = await makePaidOrder(C, { photos: 1 });
    const use = (name: string, input: unknown, id: string) => ({ type: "tool_use", id, name, input }) as Anthropic.ToolUseBlock;
    const claude = fakeClaude([
      {
        content: [
          text("Проверю."),
          use("get_generation_status", {}, "toolu_a"),
          use("generate_keyframe", { scene: 99 }, "toolu_b"),
          use("generate_keyframe", { scene: 1 }, "toolu_c"),
          use("generate_video", { scene: 1, motion_prompt: "push-in" }, "toolu_d"),
        ],
        stop_reason: "tool_use",
      },
      { content: [text("Понял.")], stop_reason: "end_turn" },
    ]);
    const events = await turn(orderId, claude, "Сделай кадры");
    const tools = events.filter((e) => e.type === "tool");
    expect(tools).toEqual([
      { type: "tool", ok: true, summary: "Генераций пока нет. Модель видео сейчас: Kling 3.0 Pro 1080p." },
      { type: "tool", ok: false, summary: "В ролике 6 сцен — сцены 99 нет." },
      { type: "tool", ok: false, summary: "У сцены 1 нет промпта — сначала сохрани её через update_scenes." },
      { type: "tool", ok: false, summary: "У сцены 1 нет выбранного кадра. Видео делается из кадра, который выбрал админ." },
    ]);
    // В запросе Claude — все инструменты генераций.
    expect(claude.requests[0].tools?.map((t) => (t as { name: string }).name)).toEqual(["update_scenes", "estimate_generation", "generate_keyframe", "generate_video", "get_generation_status"]);
    const { count } = await admin.from("generations").select("id", { count: "exact", head: true }).eq("order_id", orderId);
    expect(count).toBe(0);
  });
});
