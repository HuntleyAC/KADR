import { describe, expect, it } from "vitest";
import { costUsd, parsePrices } from "./pricing";

const prices = parsePrices({
  "claude-opus-5-5": { input: 4, output: 20, cache_read: 0.2, cache_write: 5 },
});

describe("стоимость запроса к Claude", () => {
  it("считает все четыре вида токенов по тарифу", () => {
    // 10k вход + 2k выход + 50k чтение кэша + 8k запись кэша
    // = 0.04 + 0.04 + 0.01 + 0.04 = 0.13
    const usage = { input_tokens: 10_000, output_tokens: 2_000, cache_read_input_tokens: 50_000, cache_creation_input_tokens: 8_000 };
    expect(costUsd(usage, "claude-opus-5-5", prices)).toBe(0.13);
  });

  it("пустые поля кэша — ноль", () => {
    expect(costUsd({ input_tokens: 1_000_000, output_tokens: 0, cache_read_input_tokens: null }, "claude-opus-5-5", prices)).toBe(4);
  });

  it("модель без тарифа — null, а не ноль", () => {
    expect(costUsd({ input_tokens: 1, output_tokens: 1 }, "claude-unknown", prices)).toBeNull();
  });

  it("битые тарифы в настройках не роняют разбор", () => {
    expect(parsePrices({ x: { input: "4" } })).toEqual({});
    expect(parsePrices(null)).toEqual({});
  });
});
