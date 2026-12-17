import { describe, expect, it } from "vitest";
import { buildVCard, cardData, escapeVCard, langParam } from "./vcard";

describe("vCard", () => {
  it("escapes special characters", () => {
    expect(escapeVCard("a,b;c\\d\ne")).toBe("a\\,b\;c\\\\d\\ne");
  });

  it("builds a valid vCard 3.0 with CRLF line endings", () => {
    const v = buildVCard(cardData("ru"));
    expect(v.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
    expect(v.endsWith("END:VCARD\r\n")).toBe(true);
    expect(v).toContain("N:Чупин;Арсений;;;\r\n");
    expect(v).toContain("FN:Арсений Чупин\r\n");
    expect(v).toContain("TITLE:CEO & Founder\r\n");
    expect(v).toContain("ORG:KADR\r\n");
    expect(v).toContain("TEL;TYPE=CELL,VOICE:+77772000502\r\n");
    expect(v).toMatch(/URL:https:\/\//);
    expect(v.split("\r\n").every((l) => !l.includes("\n"))).toBe(true);
  });

  it("uses Latin name in English", () => {
    const v = buildVCard(cardData("en"));
    expect(v).toContain("N:Chupin;Arsenii;;;");
    expect(v).toContain("FN:Arsenii Chupin");
  });

  it("skips email while it is not filled in", () => {
    // в site-config email пока [ЗАПОЛНИТЬ] — строки EMAIL нет
    expect(buildVCard({ ...cardData("ru"), email: null })).not.toContain("EMAIL");
  });

  it("reads lang from query", () => {
    expect(langParam("http://x/api/vcard?lang=en")).toBe("en");
    expect(langParam("http://x/api/vcard")).toBe("ru");
  });
});
