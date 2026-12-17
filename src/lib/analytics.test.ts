import { describe, expect, it } from "vitest";
import { metrikaEnabled, trackablePath, ymId } from "./analytics";

describe("analytics", () => {
  it("accepts only a numeric counter id", () => {
    expect(ymId("12345678")).toBe(12345678);
    expect(ymId(" 12345678 ")).toBe(12345678);
    expect(ymId("")).toBeNull();
    expect(ymId("abc")).toBeNull();
    expect(ymId(undefined)).toBeNull();
  });

  it("is on only in production with an id", () => {
    expect(metrikaEnabled("production", "12345678")).toBe(true);
    expect(metrikaEnabled("development", "12345678")).toBe(false);
    expect(metrikaEnabled("production", "")).toBe(false);
  });

  it("never tracks admin, login and personal order links", () => {
    for (const p of ["/admin", "/admin/orders/1", "/login", "/auth/confirm", "/o/abcdef"]) expect(trackablePath(p)).toBe(false);
    for (const p of ["/", "/en/l/couples", "/orders/new", "/orders/abc/step/1", "/contacts"]) expect(trackablePath(p)).toBe(true);
  });
});
