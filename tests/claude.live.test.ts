/**
 * Проверка с НАСТОЯЩИМ Claude (тратит деньги: ~$0,1–0,3 за прогон).
 * Не входит в npm run check — запускается вручную: npm run test:claude
 *
 * Тот же код, что у кнопки «Отправить» в админке (runChatTurn), на временном
 * оплаченном заказе: Claude пишет 3 сцены инструментом update_scenes, затем
 * правит одну. Проверяет, что ключ и модель работают, сцены сохраняются,
 * стоимость считается и второй запрос читает неизменную часть из кэша.
 */
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, expect, it } from "vitest";
import { admin, makePaidOrder, testUsers, type TestUser } from "./helpers";
import { getSpend, runChatTurn, type ChatEvent } from "@/lib/claude/engine";

const users = testUsers("claude-live-test");
const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5-5";
let C: TestUser;
let orderId: string;

beforeAll(async () => {
  await users.cleanupStale();
  C = await users.make("c");
  ({ orderId } = await makePaidOrder(C, { photos: 1 }));
  // 30 секунд — 3 сцены: короче ответ, дешевле проверка.
  await admin.from("orders").update({ duration_sec: 30 }).eq("id", orderId);
});

afterAll(async () => {
  await users.cleanup();
});

async function turn(text: string) {
  const events: ChatEvent[] = [];
  await runChatTurn({ admin, anthropic: new Anthropic(), model, orderId, actorId: C.id, text, emit: (e) => events.push(e) });
  const answer = events.flatMap((e) => (e.type === "text" ? [e.text] : [])).join("");
  console.log(`\n— Админ: ${text}\n— Claude: ${answer.slice(0, 600)}`);
  return events;
}

it("Claude пишет сцены, правит их, стоимость считается, кэш работает", { timeout: 300_000 }, async () => {
  const first = await turn("Предложи короткий сценарий из 3 сцен и сразу сохрани все 3 сцены инструментом update_scenes. В чате ответь одной фразой.");
  const errors = first.filter((e) => e.type === "error");
  expect(errors, JSON.stringify(errors)).toEqual([]);
  expect(first.some((e) => e.type === "tool" && e.ok)).toBe(true);
  expect(first.at(-1)?.type).toBe("done");

  const { data: scenes } = await admin.from("scenes").select("number, prompt, updated_by").eq("order_id", orderId).order("number");
  expect(scenes?.map((s) => s.number)).toEqual([1, 2, 3]);
  expect(scenes?.every((s) => s.prompt.length > 0 && s.updated_by === "claude")).toBe(true);

  const second = await turn("Сделай описание сцены 1 на одно предложение короче и сохрани. В чате ответь одной фразой.");
  expect(second.filter((e) => e.type === "error")).toEqual([]);

  const { data: rows } = await admin
    .from("ai_messages")
    .select("cost_usd, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens")
    .eq("order_id", orderId)
    .eq("role", "assistant")
    .order("id");
  console.table(rows);
  expect(rows!.every((r) => r.cost_usd !== null && Number(r.cost_usd) > 0)).toBe(true);
  // Со второго запроса неизменная часть (промпт, данные заказа, фото, прошлая переписка) читается из кэша.
  expect(rows!.slice(1).every((r) => r.cache_read_tokens > 0)).toBe(true);

  const spend = await getSpend(admin, orderId);
  console.log(`\nИтого Claude: $${spend.claudeUsd.toFixed(4)} за ${rows!.length} запросов (модель ${model})`);
});
