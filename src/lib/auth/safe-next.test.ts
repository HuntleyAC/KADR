import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("пропускает пути внутри сайта", () => {
    expect(safeNext("/orders/123")).toBe("/orders/123");
    expect(safeNext("/admin?x=1")).toBe("/admin?x=1");
  });

  it("не пускает на чужие сайты", () => {
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext("evil")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});
