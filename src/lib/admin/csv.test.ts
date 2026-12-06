import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("BOM, заголовок, строки через CRLF", () => {
    expect(toCsv(["email", "date"], [["a@b.kz", "2026-12-06"]])).toBe("﻿email,date\r\na@b.kz,2026-12-06\r\n");
  });

  it("кавычки и запятые экранируются, формулы обезвреживаются", () => {
    const csv = toCsv(["v"], [['say "hi", ok'], ["=HYPERLINK(1)"], ["-1"]]);
    expect(csv).toContain('"say ""hi"", ok"');
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain("'-1");
  });
});
