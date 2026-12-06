/**
 * Дымовая проверка сайта «глазами» трёх пользователей: гость, клиент, админ.
 *
 * Запускает отдельный `next dev` (своя папка сборки .next-smoke, свой порт),
 * создаёт временного пользователя, входит за него и открывает страницы с его
 * cookie — как браузер после входа по ссылке. Проверяет коды ответов и
 * содержимое, а главное — что в логе сервера нет ошибок рендеринга
 * (вроде «Date.now() while prerendering»), которые видны только у вошедшего.
 *
 * Запуск: npm run test:smoke
 */
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PORT = 3210;
const BASE = `http://localhost:${PORT}`;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SECRET_KEY!;

const admin = createClient(url, secretKey, { auth: { persistSession: false } });
const runId = randomUUID().slice(0, 8);
const clientEmail = `smoke-test-${runId}-client@example.com`;
const adminEmail = `smoke-test-${runId}-admin@example.com`;
const userIds: string[] = [];

let server: ChildProcess;
let serverLog = "";
const cookies: Record<"client" | "admin", string> = { client: "", admin: "" };

// Создаёт подтверждённого пользователя и возвращает cookie сессии
// ровно в том виде, в каком их ставит сайт после входа.
async function sessionCookie(email: string): Promise<string> {
  const password = `${randomUUID()}Aa1!`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  userIds.push(data.user.id);

  const jar = new Map<string, string>();
  const ssr = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const signIn = await ssr.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
}

async function get(path: string, cookie = "") {
  const res = await fetch(BASE + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  return { status: res.status, location: res.headers.get("location") ?? "", html: await res.text() };
}

async function waitForServer() {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(BASE + "/login", { redirect: "manual" })).status < 500) return;
    } catch {
      // ещё не поднялся
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`next dev не поднялся за 2 минуты. Лог:\n${serverLog}`);
}

async function cleanupStale() {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) {
    if (u.email?.startsWith("smoke-test-")) await admin.auth.admin.deleteUser(u.id);
  }
}

beforeAll(async () => {
  await cleanupStale();
  cookies.client = await sessionCookie(clientEmail);
  cookies.admin = await sessionCookie(adminEmail);

  server = spawn("npx", ["next", "dev", "-p", String(PORT)], {
    env: {
      ...process.env,
      NEXT_DIST_DIR: ".next-smoke",
      // Для проверки админом назначаем только временного пользователя.
      ADMIN_EMAILS: adminEmail,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout?.on("data", (d) => (serverLog += d));
  server.stderr?.on("data", (d) => (serverLog += d));
  await waitForServer();
}, 180_000);

afterAll(async () => {
  server?.kill("SIGTERM");
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
});

describe("гость", () => {
  it("видит главную с кнопкой «Войти»", async () => {
    const r = await get("/");
    expect(r.status).toBe(200);
    expect(r.html).toContain("KADR");
    expect(r.html).toContain("Войти");
  });

  it("видит страницу входа", async () => {
    const r = await get("/login");
    expect(r.status).toBe(200);
    expect(r.html).toContain("Получить ссылку");
  });

  it("из админки уходит на вход", async () => {
    const r = await get("/admin");
    expect(r.status).toBe(307);
    expect(r.location).toContain("/login?next=%2Fadmin");
  });
});

describe("клиент после входа", () => {
  it("видит главную со своим email и «Выйти», без ссылки на админку", async () => {
    const r = await get("/", cookies.client);
    expect(r.status).toBe(200);
    expect(r.html).toContain(clientEmail);
    expect(r.html).toContain("Выйти");
    expect(r.html).not.toContain('href="/admin"');
  });

  it("со страницы входа уходит на главную", async () => {
    const r = await get("/login", cookies.client);
    expect(r.html).toMatch(/NEXT_REDIRECT|^$/);
  });

  it("в админку не попадает (404)", async () => {
    const r = await get("/admin", cookies.client);
    expect(r.html).not.toContain("Вы вошли как");
    expect(r.status).toBe(404);
  });
});

describe("админ после входа", () => {
  it("видит ссылку на админку", async () => {
    const r = await get("/", cookies.admin);
    expect(r.status).toBe(200);
    expect(r.html).toContain('href="/admin"');
  });

  it("открывает админку", async () => {
    const r = await get("/admin", cookies.admin);
    expect(r.status).toBe(200);
    expect(r.html).toContain("Вы вошли как");
    expect(r.html).toContain(adminEmail);
  });
});

describe("лог сервера", () => {
  it("без ошибок рендеринга", async () => {
    // Ошибки валидации Next.js пишутся в лог чуть позже ответа.
    await new Promise((r) => setTimeout(r, 2000));
    const errors = serverLog
      .split("\n")
      .filter((line) => /\bError\b|⨯/.test(line));
    expect(errors, `Ошибки в логе next dev:\n${serverLog}`).toEqual([]);
  });
});
