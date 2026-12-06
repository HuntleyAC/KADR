import { describe, expect, it } from "vitest";
import { buildRequest, scenesSnapshot, type OrderContext, type StoredMessage } from "./request";

const ctx: OrderContext = {
  systemPrompt: "Ты — сценарист.",
  styleName: "Pixar-3D анимация",
  styleTemplate: "Тёплый свет, мягкие формы.",
  order: {
    number: 1081,
    occasion: "anniversary",
    occasion_other: null,
    // Ключи в «случайном» порядке: текст всё равно должен выйти одинаковым.
    story: { free: "Через три года сделал предложение.", met: "На катке Медеу." },
    duration_sec: 60,
    voiceover: "ru",
    text_overlay: true,
  },
  heroes: [
    { id: "h1", name: "Асель", age: 29, role: "partner", photos: [{ mediaType: "image/jpeg", data: "AAAA" }, { mediaType: "image/jpeg", data: "BBBB" }] },
    { id: "h2", name: "Болат", age: 31, role: "me", photos: [{ mediaType: "image/jpeg", data: "CCCC" }] },
  ],
};

const user = (text: string): StoredMessage => ({ role: "user", content: [{ type: "text", text }], model: null });
const assistant = (text: string, model = "claude-opus-5-5"): StoredMessage => ({
  role: "assistant",
  content: [
    { type: "thinking", thinking: "", signature: "sig" },
    { type: "text", text },
  ],
  model,
});

describe("запрос к Claude", () => {
  it("метки кэша: конец системного промпта, конец данных заказа и авто-метка на хвосте", () => {
    const req = buildRequest(ctx, [user("Напиши сценарий")], "claude-opus-5-5");
    expect(req.cache_control).toEqual({ type: "ephemeral" });
    const system = req.system as { cache_control?: unknown }[];
    expect(system.at(-1)?.cache_control).toEqual({ type: "ephemeral" });
    const context = req.messages[0].content as { type: string; cache_control?: unknown }[];
    expect(context.at(-1)).toMatchObject({ type: "image", cache_control: { type: "ephemeral" } });
    // Ровно две явные метки (лимит API — 4 вместе с авто-меткой).
    const marks = JSON.stringify(req).match(/"cache_control"/g)!.length;
    expect(marks).toBe(3);
  });

  it("данные заказа: история по порядку полей, герои, фото картинками", () => {
    const req = buildRequest(ctx, [], "claude-opus-5-5");
    const blocks = req.messages[0].content as { type: string; text?: string }[];
    const text = blocks[0].text!;
    expect(text).toContain("Данные заказа KADR-1081");
    expect(text).toContain("60 секунд — 6 сцен");
    expect(text.indexOf("На катке")).toBeLessThan(text.indexOf("Через три года"));
    expect(text).toContain("Асель — ");
    expect(blocks.filter((b) => b.type === "image")).toHaveLength(3);
  });

  it("начало запроса не меняется, когда переписка растёт (иначе кэш не сработает)", () => {
    const first = buildRequest(ctx, [user("Напиши сценарий")], "claude-opus-5-5");
    const second = buildRequest(ctx, [user("Напиши сценарий"), assistant("Готово"), user("Сделай сцену 2 веселее")], "claude-opus-5-5");
    const strip = (v: unknown) => JSON.parse(JSON.stringify(v, (k, val) => (k === "cache_control" ? undefined : val)));
    expect(strip(second.tools)).toEqual(strip(first.tools));
    expect(strip(second.system)).toEqual(strip(first.system));
    expect(strip(second.messages.slice(0, first.messages.length))).toEqual(strip(first.messages));
  });

  it("блоки рассуждений другой модели убираются, своей — остаются", () => {
    const rows = [user("a"), assistant("old", "claude-sonnet-5-5"), user("b"), assistant("new")];
    const req = buildRequest(ctx, rows, "claude-opus-5-5");
    const types = req.messages.slice(1).map((m) => (m.content as { type: string }[]).map((b) => b.type).join("+"));
    expect(types).toEqual(["text", "text", "text", "thinking+text"]);
  });

  it("снимок сцен с именами героев", () => {
    const snap = scenesSnapshot(
      [{ number: 2, description: "Предложение", prompt: "p", voiceover_text: "", overlay_text: "2022", hero_ids: ["h1", "h2"] }],
      ctx.heroes,
      6,
    );
    expect(snap).toContain("1 из 6");
    expect(snap).toContain("Сцена 2 (герои: Асель, Болат)");
    expect(snap).toContain("Озвучка: —");
    expect(scenesSnapshot([], ctx.heroes, 6)).toBe("[Сцен пока нет. Нужно 6.]");
  });
});
