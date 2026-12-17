import { describe, expect, it } from "vitest";
import { alternates, localePath, splitLang, switchLangPath } from "./i18n";

describe("i18n paths", () => {
  it("adds /en prefix only for English", () => {
    expect(localePath("ru", "/about")).toBe("/about");
    expect(localePath("en", "/about")).toBe("/en/about");
    expect(localePath("en", "/")).toBe("/en");
  });

  it("splits language from path", () => {
    expect(splitLang("/en")).toEqual({ lang: "en", path: "/" });
    expect(splitLang("/en/l/couples")).toEqual({ lang: "en", path: "/l/couples" });
    expect(splitLang("/news")).toEqual({ lang: "ru", path: "/news" });
    // /english — не английская версия, а просто адрес
    expect(splitLang("/english")).toEqual({ lang: "ru", path: "/english" });
  });

  it("switches to the same page in the other language", () => {
    expect(switchLangPath("/")).toBe("/en");
    expect(switchLangPath("/en")).toBe("/");
    expect(switchLangPath("/about")).toBe("/en/about");
    expect(switchLangPath("/en/news/why-kadr")).toBe("/news/why-kadr");
    expect(switchLangPath("/l/couples")).toBe("/en/l/couples");
  });

  it("sends pages without translation to the other home page", () => {
    expect(switchLangPath("/orders/new")).toBe("/en");
    expect(switchLangPath("/admin")).toBe("/en");
    expect(switchLangPath("/o/abc")).toBe("/en");
  });

  it("builds hreflang alternates", () => {
    expect(alternates("en", "/team")).toEqual({
      canonical: "/en/team",
      languages: { ru: "/team", en: "/en/team", "x-default": "/team" },
    });
  });
});
