import { describe, expect, it } from "vitest";
import { parseUtmCookie, pickUtm, serializeUtm, withUtm } from "./utm";

describe("utm", () => {
  it("picks only utm_* params", () => {
    expect(pickUtm(new URLSearchParams("utm_source=instagram&utm_medium=bio&x=1&utm_campaign="))).toEqual({
      utm_source: "instagram",
      utm_medium: "bio",
    });
    expect(pickUtm(new URLSearchParams("a=1"))).toBeNull();
  });

  it("round-trips through the cookie", () => {
    const utm = { utm_source: "mailchimp", utm_campaign: "launch dec" };
    expect(parseUtmCookie(encodeURIComponent(serializeUtm(utm)))).toEqual(utm);
    expect(parseUtmCookie(serializeUtm(utm))).toEqual(utm);
    expect(parseUtmCookie(undefined)).toBeNull();
    expect(parseUtmCookie("%E0%A4%A")).toBeNull();
  });

  it("adds utm to links without overriding existing ones", () => {
    expect(withUtm("/orders/new", { utm_source: "ig" })).toBe("/orders/new?utm_source=ig");
    expect(withUtm("/contacts?utm_campaign=partners", { utm_source: "ig", utm_campaign: "x" })).toBe(
      "/contacts?utm_campaign=partners&utm_source=ig",
    );
    expect(withUtm("/orders/new", null)).toBe("/orders/new");
  });
});
