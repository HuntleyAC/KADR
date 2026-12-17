import { describe, expect, it } from "vitest";
import { formatPostDate, parseFrontmatter, parsePost } from "./news-parse";

const src = (fm: string, body = "Текст поста") => `---\n${fm}\n---\n${body}\n`;

describe("news frontmatter", () => {
  it("parses key-value pairs with quotes and colons", () => {
    const { data, body } = parseFrontmatter(src('title: "Фаза 1: схема"\ndraft: true', "Тело"));
    expect(data).toEqual({ title: "Фаза 1: схема", draft: "true" });
    expect(body).toBe("Тело");
  });

  it("parses a draft without a date", () => {
    const p = parsePost("why-kadr.ru.md", src('title: Почему\ndate: "[ЗАПОЛНИТЬ]"\nlang: ru\nsummary: Коротко\ndraft: true'));
    expect(p).toMatchObject({ slug: "why-kadr", lang: "ru", draft: true, time: null, cover: null });
  });

  it("fails a published post without a real date", () => {
    expect(() => parsePost("x.ru.md", src('title: X\ndate: "[ЗАПОЛНИТЬ]"\nlang: ru\nsummary: S\ndraft: false'))).toThrow(/ГГГГ-ММ-ДД/);
  });

  it("checks lang against the file name and required fields", () => {
    expect(() => parsePost("x.en.md", src("title: X\ndate: 2026-12-01\nlang: ru\nsummary: S\ndraft: false"))).toThrow(/lang/);
    expect(() => parsePost("x.ru.md", src("title: X\nlang: ru\nsummary: S\ndraft: false"))).toThrow(/date/);
    expect(() => parsePost("X.ru.md", src("title: X"))).toThrow(/имя/);
  });

  it("parses a published post with a date and cover", () => {
    const p = parsePost("mvp.en.md", src("title: MVP\ndate: 2026-12-08\nlang: en\nsummary: S\ncover: /news/mvp.jpg\ndraft: false"));
    expect(p.time).toBe(Date.UTC(2026, 11, 8));
    expect(p.cover).toBe("/news/mvp.jpg");
    expect(formatPostDate(p, "en")).toBe("8 December 2026");
    expect(formatPostDate(p, "ru")).toBe("8 декабря 2026 г.");
  });
});
