// Каждое действие админки должно первым делом проверять админа.
// Тест читает исходник и падает, если в какой-то экспортированной функции
// первая строка — не requireAdmin(). Так новое действие без проверки не пройдёт.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(__dirname, "actions.ts"), "utf8");
const actions = [...source.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n\s*(.+)/g)].map((m) => ({ name: m[1], first: m[2] }));

describe("действия админки", () => {
  it("найдены", () => {
    expect(actions.length).toBeGreaterThanOrEqual(8);
  });

  it.each(actions)("$name начинается с requireAdmin()", ({ first }) => {
    expect(first).toMatch(/^(const user = )?await requireAdmin\(\);$/);
  });
});
