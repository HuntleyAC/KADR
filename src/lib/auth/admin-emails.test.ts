import { describe, expect, it } from "vitest";
import { isAdminEmail, parseAdminEmails } from "./admin-emails";

describe("ADMIN_EMAILS", () => {
  it("разбирает список: пробелы, регистр, пустые элементы", () => {
    expect(parseAdminEmails(" A@x.kz, ,b@Y.kz ")).toEqual(["a@x.kz", "b@y.kz"]);
    expect(parseAdminEmails(undefined)).toEqual([]);
  });

  it("убирает кавычки, если их ввели вместе со значением", () => {
    expect(parseAdminEmails('"a@x.kz"')).toEqual(["a@x.kz"]);
    expect(parseAdminEmails("'a@x.kz', \"b@y.kz\"")).toEqual(["a@x.kz", "b@y.kz"]);
  });

  it("пускает только email из списка, без учёта регистра", () => {
    expect(isAdminEmail("a@x.kz", "a@x.kz,b@y.kz")).toBe(true);
    expect(isAdminEmail(" B@Y.KZ ", "a@x.kz,b@y.kz")).toBe(true);
    expect(isAdminEmail("c@z.kz", "a@x.kz,b@y.kz")).toBe(false);
  });

  it("никого не пускает, если список пуст или email нет", () => {
    expect(isAdminEmail("a@x.kz", "")).toBe(false);
    expect(isAdminEmail("a@x.kz", undefined)).toBe(false);
    expect(isAdminEmail(null, "a@x.kz")).toBe(false);
    expect(isAdminEmail("", "a@x.kz")).toBe(false);
  });

  it("не путает похожие адреса", () => {
    expect(isAdminEmail("a@x.kz.evil.com", "a@x.kz")).toBe(false);
    expect(isAdminEmail("xa@x.kz", "a@x.kz")).toBe(false);
  });
});
