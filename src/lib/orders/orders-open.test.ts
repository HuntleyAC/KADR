import { describe, expect, it } from "vitest";
import { parseOrdersOpen } from "./orders-open";

describe("parseOrdersOpen", () => {
  it("по умолчанию закрыто", () => {
    expect(parseOrdersOpen(undefined)).toBe(false);
    expect(parseOrdersOpen("")).toBe(false);
    expect(parseOrdersOpen("false")).toBe(false);
    expect(parseOrdersOpen("0")).toBe(false);
    expect(parseOrdersOpen("ture")).toBe(false);
  });

  it("открыто только явным значением, кавычки и регистр не мешают", () => {
    expect(parseOrdersOpen("true")).toBe(true);
    expect(parseOrdersOpen(' "TRUE" ')).toBe(true);
    expect(parseOrdersOpen("1")).toBe(true);
    expect(parseOrdersOpen("yes")).toBe(true);
  });
});
