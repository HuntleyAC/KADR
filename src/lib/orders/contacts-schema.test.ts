import { describe, expect, it } from "vitest";
import { contactsSchema, normalizePhone, normalizeTelegram } from "./schema";

const parse = (v: Record<string, string>) => contactsSchema.safeParse(v);
const errors = (v: Record<string, string>) => {
  const r = parse(v);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
};

describe("контакты", () => {
  it("приводит телефон к +7XXXXXXXXXX", () => {
    expect(normalizePhone("8 701 123-45-67")).toBe("+77011234567");
    expect(normalizePhone("+7 (701) 1234567")).toBe("+77011234567");
    expect(normalizePhone("77011234567")).toBe("+77011234567");
    expect(normalizePhone("123")).toBe("123");
  });

  it("приводит Telegram к @username", () => {
    expect(normalizeTelegram("asel_k")).toBe("@asel_k");
    expect(normalizeTelegram("https://t.me/asel_k")).toBe("@asel_k");
    expect(normalizeTelegram(" @asel_k ")).toBe("@asel_k");
    expect(normalizeTelegram("")).toBe("");
  });

  it("имя + телефон или Telegram — достаточно одного", () => {
    expect(parse({ contact_name: "Асель", contact_phone: "87011234567" }).data).toEqual({
      contact_name: "Асель",
      contact_phone: "+77011234567",
      contact_telegram: null,
      contact_email: null,
    });
    expect(parse({ contact_name: "Асель", contact_telegram: "asel_k", contact_email: "A@Mail.KZ" }).data).toEqual({
      contact_name: "Асель",
      contact_phone: null,
      contact_telegram: "@asel_k",
      contact_email: "a@mail.kz",
    });
  });

  it("без телефона и Telegram — ошибка", () => {
    expect(errors({ contact_name: "Асель" })).toEqual({ contact_phone: "phoneOrTelegram" });
  });

  it("имя обязательно", () => {
    expect(errors({ contact_name: " ", contact_phone: "+77011234567" })).toEqual({ contact_name: "required" });
  });

  it("проверяет формат телефона, Telegram и email", () => {
    expect(errors({ contact_name: "А", contact_phone: "+7701123" }).contact_phone).toBe("phone");
    expect(errors({ contact_name: "А", contact_phone: "+12025550123" }).contact_phone).toBe("phone");
    expect(errors({ contact_name: "А", contact_telegram: "@ab" }).contact_telegram).toBe("telegram");
    expect(errors({ contact_name: "А", contact_telegram: "@1asel" }).contact_telegram).toBe("telegram");
    expect(errors({ contact_name: "А", contact_phone: "+77011234567", contact_email: "нет" }).contact_email).toBe("email");
  });
});
