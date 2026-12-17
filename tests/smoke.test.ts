/**
 * Дымовая проверка сайта «глазами» трёх пользователей: гость, клиент, админ.
 *
 * Запускает отдельный `next dev` (своя папка сборки .next-smoke, свой порт)
 * с НАСТОЯЩИМ ADMIN_EMAILS из .env.local и открывает страницы с cookie
 * настоящих сессий — как браузер после входа по ссылке:
 *   - клиент — временный пользователь smoke-test-…@example.com (удаляется);
 *   - админ — ваш настоящий пользователь из ADMIN_EMAILS. Сессия создаётся
 *     через админский API (generateLink + verifyOtp), письмо НЕ отправляется,
 *     после теста сессия закрывается. Если такого пользователя нет — тест
 *     падает с объяснением: значит, в админку вы бы не попали.
 * Проверяет коды ответов, содержимое и что в логе сервера нет ошибок
 * рендеринга (вроде «Date.now() while prerendering»).
 *
 * Запуск: npm run test:smoke
 */
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { spawn, type ChildProcess } from "node:child_process";
import { turnstileTestEnv } from "../e2e/turnstile-test-keys";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseAdminEmails } from "@/lib/auth/admin-emails";

const PORT = 3210;
const BASE = `http://localhost:${PORT}`;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SECRET_KEY!;

const admin = createClient(url, secretKey, { auth: { persistSession: false } });
const runId = randomUUID().slice(0, 8);
const clientEmail = `smoke-test-${runId}-client@example.com`;
const realAdminEmails = parseAdminEmails(process.env.ADMIN_EMAILS);
let adminEmail = "";
const userIds: string[] = [];
const signOuts: Array<() => Promise<unknown>> = [];

let server: ChildProcess;
let testOrder: { id: string; number: number };
let paidOrder: { id: string; number: number };
let serverLog = "";
const cookies: Record<"client" | "admin", string> = { client: "", admin: "" };

// Клиент Supabase, который складывает cookie сессии в «банку» — ровно в том
// виде, в каком их ставит сайт после входа.
function cookieJarClient() {
  const jar = new Map<string, string>();
  const ssr = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const header = () => [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  return { ssr, header };
}

// Временный подтверждённый пользователь (удаляется после теста).
async function tempUserCookie(email: string): Promise<string> {
  const password = `${randomUUID()}Aa1!`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  userIds.push(data.user.id);

  const { ssr, header } = cookieJarClient();
  const signIn = await ssr.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return header();
}

// Сессия НАСТОЯЩЕГО админа из ADMIN_EMAILS — как после перехода по ссылке
// из письма, но без письма. Пользователя не создаёт.
async function realAdminCookie(): Promise<string> {
  if (realAdminEmails.length === 0) {
    throw new Error("ADMIN_EMAILS в .env.local пуст — в админку не попадёт никто.");
  }
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const known = data.users.filter((u) => !u.email?.match(/^(rls|smoke)-test-/));
  const user = known.find((u) => u.email && realAdminEmails.includes(u.email.toLowerCase()));
  if (!user?.email) {
    const mask = (e = "") => e.replace(/^(.{2})[^@]*/, "$1•••");
    throw new Error(
      `Ни один адрес из ADMIN_EMAILS (${realAdminEmails.map(mask).join(", ")}) ` +
        `не найден среди пользователей Supabase (${known.map((u) => mask(u.email)).join(", ") || "нет"}). ` +
        `Войдите на сайт с адресом из ADMIN_EMAILS или исправьте ADMIN_EMAILS.`,
    );
  }
  if (!user.email_confirmed_at) throw new Error("У админа не подтверждён email — requireAdmin() его не пустит.");

  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  if (link.error) throw link.error;
  const { ssr, header } = cookieJarClient();
  const verified = await ssr.auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: "magiclink",
  });
  if (verified.error) throw verified.error;
  // Закрыть только эту сессию — остальные ваши входы не трогаем.
  signOuts.push(() => ssr.auth.signOut({ scope: "local" }));
  adminEmail = user.email;
  return header();
}

async function get(path: string, cookie = "") {
  const res = await fetch(BASE + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  const html = await res.text();
  // Серверная страница взяла значение (не компонент) из модуля "use client" — в HTML попадает служебный код.
  expect(html, `${path}: значение из клиентского модуля на сервере`).not.toContain("from the server but");
  return { status: res.status, location: res.headers.get("location") ?? "", type: res.headers.get("content-type") ?? "", html };
}

// Заказы временных пользователей удаляем до самих пользователей (orders → users: restrict).
async function deleteUsers(ids: string[]) {
  if (!ids.length) return;
  await admin.from("orders").delete().in("user_id", ids);
  for (const id of ids) await admin.auth.admin.deleteUser(id);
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
    if (u.email?.startsWith("smoke-test-")) await deleteUsers([u.id]);
  }
}

beforeAll(async () => {
  await cleanupStale();
  cookies.client = await tempUserCookie(clientEmail);
  cookies.admin = await realAdminCookie();

  // Черновик временного клиента — для карточки заказа в админке.
  const order = await admin.from("orders").insert({ user_id: userIds[0], occasion: "birthday" }).select("id, number").single();
  if (order.error) throw order.error;
  testOrder = order.data;
  const hero = await admin.from("heroes").insert({ order_id: testOrder.id, name: "Смоук-Герой", role: "me" });
  if (hero.error) throw hero.error;
  // Оплаченный заказ — для чата с Claude, сцен и расходов (статус ставим напрямую: проверяем показ страницы).
  const paid = await admin.from("orders").insert({ user_id: userIds[0], occasion: "wedding", duration_sec: 30, status: "paid" }).select("id, number").single();
  if (paid.error) throw paid.error;
  paidOrder = paid.data;

  server = spawn("npx", ["next", "dev", "-p", String(PORT)], {
    // ADMIN_EMAILS не подменяем: проверяем настоящую настройку из .env.local.
    // ORDERS_OPEN=false — проверяем режим «до запуска» (лист ожидания).
    // Открытый режим проходит e2e (playwright.config.ts).
    // Telegram выключен: тесты не шлют уведомления владельцу.
    // Higgsfield — на несуществующий адрес: smoke ничего не генерирует и денег не тратит.
    env: { ...process.env, ...turnstileTestEnv, NEXT_DIST_DIR: ".next-smoke", ORDERS_OPEN: "false", TELEGRAM_BOT_TOKEN: "", HIGGSFIELD_BASE_URL: "http://127.0.0.1:9", HIGGSFIELD_API_KEY: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout?.on("data", (d) => (serverLog += d));
  server.stderr?.on("data", (d) => (serverLog += d));
  await waitForServer();
}, 180_000);

afterAll(async () => {
  server?.kill("SIGTERM");
  for (const signOut of signOuts) await signOut();
  await deleteUsers(userIds);
});

// Публичные страницы с английской версией (путь без /en). Дополнять при добавлении страниц.
const PUBLIC_PATHS = ["/", "/about", "/team", "/contacts", "/l/couples", "/l/parents", "/l/birthday", "/l/partners", "/news"];

// Кириллица в HTML без скриптов и стилей: текст, атрибуты (alt, title, aria-label), метаданные.
function cyrillicIn(html: string): string[] {
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
  return [...visible.matchAll(/[А-Яа-яЁё][^<>"]{0,30}/g)].map((m) => m[0]);
}

describe("публичные страницы: RU и EN", () => {
  it.each(PUBLIC_PATHS)("%s — обе версии открываются, у EN свой lang и hreflang, без русских строк", async (path) => {
    const ru = await get(path);
    expect(ru.status).toBe(200);
    expect(ru.html).toContain('<html lang="ru"');
    const enPath = path === "/" ? "/en" : `/en${path}`;
    const en = await get(enPath);
    expect(en.status).toBe(200);
    expect(en.html).toContain('<html lang="en"');
    expect(en.html).toMatch(/hrefLang="ru"/);
    expect(cyrillicIn(en.html), `${enPath}: русские строки`).toEqual([]);
    // Незаполненные данные ([ЗАПОЛНИТЬ…]) на сайте не показываются.
    expect(ru.html).not.toContain("[ЗАПОЛНИТЬ");
    expect(en.html).not.toContain("[ЗАПОЛНИТЬ");
  });

  it("шапка и футер: разделы, лендинги, блог, переключатель языка", async () => {
    const r = await get("/");
    for (const href of ["/about", "/team", "/news", "/contacts", "/l/couples", "/l/parents", "/l/birthday", "/l/partners"]) {
      expect(r.html).toContain(`href="${href}"`);
    }
    expect(r.html).toContain('data-testid="lang-switch"');
    const en = await get("/en");
    expect(en.html).toContain('href="/en/l/partners"');
    expect(en.html).toContain("Order form is in Russian");
  });

  it("robots.txt закрывает админку, заказы и личные ссылки; sitemap со ссылками на обе версии", async () => {
    const robots = await get("/robots.txt");
    for (const p of ["/admin", "/orders", "/o/"]) expect(robots.html).toContain(`Disallow: ${p}`);
    expect(robots.html).toContain("sitemap.xml");
    const sitemap = await get("/sitemap.xml");
    expect(sitemap.status).toBe(200);
    expect(sitemap.html).toContain('hreflang="en"');
    expect(sitemap.html).not.toContain("/admin");
  });

  it("визитка: .vcf (vCard 3.0), QR и картинка 1050×600", async () => {
    const vcf = await fetch(`${BASE}/api/vcard`);
    expect(vcf.status).toBe(200);
    expect(vcf.headers.get("content-type")).toContain("text/vcard");
    expect(vcf.headers.get("content-disposition")).toContain(".vcf");
    const text = await vcf.text();
    expect(text).toMatch(/^BEGIN:VCARD\r\nVERSION:3\.0\r\n/);
    expect(text).toContain("TITLE:CEO & Founder");
    for (const path of ["/api/vcard/qr", "/api/vcard/card", "/api/vcard/card?lang=en"]) {
      const r = await fetch(BASE + path);
      expect(r.status, path).toBe(200);
      expect(r.headers.get("content-type"), path).toBe("image/png");
      const png = Buffer.from(await r.arrayBuffer());
      if (path.startsWith("/api/vcard/card")) {
        // ширина и высота PNG — в заголовке IHDR
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1050, 600]);
      }
    }
    const page = await get("/contacts");
    expect(page.html).toContain('data-testid="save-contact"');
    expect(page.html).toContain('href="/api/vcard"');
  });

  it("лендинги: 4 × 2 языка, у каждого свой заголовок; партнёрам — кнопка на контакты", async () => {
    const titles = new Set<string>();
    for (const seg of ["couples", "parents", "birthday", "partners"]) {
      for (const prefix of ["", "/en"]) {
        const r = await get(`${prefix}/l/${seg}`);
        expect(r.status, `${prefix}/l/${seg}`).toBe(200);
        const title = /data-testid="landing-title"[^>]*>([^<]+)</.exec(r.html)?.[1];
        expect(title, `${prefix}/l/${seg}: заголовок`).toBeTruthy();
        titles.add(title!);
        expect(r.html).toMatch(/Демо, не заказ клиента|Demo, not a client order/);
      }
    }
    expect(titles.size).toBe(8);
    const ctaHref = (html: string) => /href="([^"]*)"/.exec(/<a[^>]*data-testid="landing-cta"[^>]*>/.exec(html)?.[0] ?? "")?.[1];
    expect(ctaHref((await get("/l/partners")).html)).toBe("/contacts");
    expect(ctaHref((await get("/en/l/partners")).html)).toBe("/en/contacts");
    expect(ctaHref((await get("/l/couples")).html)).toBe("/orders/new");
  });

  it("незнакомый лендинг — 404; UTM из ссылки запоминаются в cookie kadr_utm", async () => {
    expect((await get("/l/unknown")).status).toBe(404);
    expect((await get("/en/l/unknown")).status).toBe(404);
    const r = await fetch(`${BASE}/l/couples?utm_source=instagram&utm_medium=bio&utm_campaign=dec`, { redirect: "manual" });
    expect(r.headers.get("set-cookie")).toContain("kadr_utm=utm_source%3Dinstagram%26utm_medium%3Dbio%26utm_campaign%3Ddec");
    // внутренние метки (лендинг партнёров → контакты) cookie не перезаписывают
    const internal = await fetch(`${BASE}/contacts?utm_source=kadr_site&utm_medium=landing`, { redirect: "manual" });
    expect(internal.headers.get("set-cookie") ?? "").not.toContain("kadr_utm");
  });

  it("новости: в разработке черновики видны (RU и EN), RSS отдаётся, незнакомый пост — 404", async () => {
    const list = await get("/news");
    expect(list.html).toContain('href="/news/why-kadr"');
    expect(list.html).toContain("Черновик");
    const en = await get("/en/news/why-kadr");
    expect(en.status).toBe(200);
    expect(cyrillicIn(en.html)).toEqual([]);
    expect((await get("/news/why-kadr")).html).toContain('data-testid="news-post"');
    const rss = await fetch(`${BASE}/news/rss.xml`);
    expect(rss.headers.get("content-type")).toContain("application/rss+xml");
    expect(await rss.text()).toContain("<rss");
    expect((await get("/news/no-such-post")).status).toBe(404);
  });

  it("несуществующая страница — 404", async () => {
    expect((await get("/no-such-page")).status).toBe(404);
  });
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

  it("видит цены на главной", async () => {
    const r = await get("/");
    expect(r.html).toMatch(/22\s500 ₸/);
  });

  it("на главной кнопка «Оформить заказ» ведёт в мастер, листа ожидания нет (даже когда заказы закрыты)", async () => {
    const r = await get("/");
    const button = /<a[^>]*data-testid="hero-order"[^>]*>Оформить заказ<\/a>/.exec(r.html)?.[0] ?? "";
    expect(button).toContain('href="/orders/new"');
    expect(r.html).not.toContain("Скоро откроем заказы");
    expect(r.html).not.toContain("Сообщить мне");
  });

  it("видит политику конфиденциальности", async () => {
    const r = await get("/privacy");
    expect(r.status).toBe(200);
    expect(r.html).toContain("Политика конфиденциальности");
  });

  it("из списка заказов уходит на вход", async () => {
    const r = await get("/orders");
    expect(r.status).toBe(307);
    expect(r.location).toContain(`/login?next=${encodeURIComponent("/orders")}`);
  });

  it("/orders/new открывается без входа (заказы закрыты — лист ожидания)", async () => {
    const r = await get("/orders/new");
    expect(r.status).toBe(200);
    expect(r.html).toContain("Скоро откроем заказы");
    expect(r.html).not.toContain('data-testid="start-order"');
  });

  it("личная ссылка: оформленный заказ — номер и статус без личных данных; черновик и чужой токен — 404", async () => {
    const { data } = await admin.from("orders").select("id, access_token").in("id", [paidOrder.id, testOrder.id]);
    const token = (id: string) => data!.find((o) => o.id === id)!.access_token;
    const paid = await get(`/o/${token(paidOrder.id)}`);
    expect(paid.status).toBe(200);
    expect(paid.html).toContain(`Заказ KADR-${paidOrder.number}`);
    expect(paid.html).toContain("Оплачен");
    expect(paid.html).toContain("noindex");
    const draft = await get(`/o/${token(testOrder.id)}`);
    expect(draft.status).toBe(404);
    expect(draft.html).not.toContain("Смоук-Герой");
    expect((await get(`/o/${"0".repeat(64)}`)).status).toBe(404);
    expect((await get("/o/short")).status).toBe(404);
  });

  it("cron очистки без секрета — 401", async () => {
    expect((await fetch(`${BASE}/api/cron/purge`)).status).toBe(401);
    expect((await fetch(`${BASE}/api/cron/purge`, { headers: { authorization: "Bearer wrong" } })).status).toBe(401);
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

  it("пока заказы закрыты — вместо мастера лист ожидания со своим email; список заказов открывается", async () => {
    const start = await get("/orders/new", cookies.client);
    expect(start.status).toBe(200);
    expect(start.html).toContain("Скоро откроем заказы");
    expect(start.html).toContain(`value="${clientEmail}"`);
    expect(start.html).not.toContain("Начать");
    const list = await get("/orders", cookies.client);
    expect(list.status).toBe(200);
    expect(list.html).toContain("Мои заказы");
  });

  it("чужой или несуществующий заказ — 404", async () => {
    const r = await get("/orders/00000000-0000-0000-0000-000000000000", cookies.client);
    expect(r.html).not.toContain("Заказ KADR-");
    expect(r.html).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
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

  it("чат с Claude ему недоступен (404), Claude не вызывается", async () => {
    const res = await fetch(`${BASE}/admin/orders/${paidOrder.id}/chat`, {
      method: "POST",
      headers: { cookie: cookies.client, "content-type": "application/json" },
      body: JSON.stringify({ text: "Привет" }),
      redirect: "manual",
    });
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('"type"');
    const { count } = await admin.from("ai_messages").select("id", { count: "exact", head: true }).eq("order_id", paidOrder.id);
    expect(count).toBe(0);
  });

  it("опрос генераций ему недоступен (404)", async () => {
    const res = await fetch(`${BASE}/admin/orders/${paidOrder.id}/generations`, { method: "POST", headers: { cookie: cookies.client }, redirect: "manual" });
    expect(res.status).toBe(404);
  });

  it("ни одна страница админки и выгрузка CSV ему не открываются (404)", async () => {
    for (const path of ["/admin/settings", "/admin/waitlist", "/admin/waitlist/csv", `/admin/orders/${testOrder.id}`, "/admin?status=all"]) {
      const r = await get(path, cookies.client);
      expect(r.status, path).toBe(404);
      expect(r.html, path).not.toContain("Смоук-Герой");
      expect(r.html, path).not.toContain("Реквизиты Kaspi");
      expect(r.type, path).not.toContain("text/csv");
    }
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

  it("видит список заказов с фильтрами", async () => {
    const r = await get("/admin?status=all", cookies.admin);
    expect(r.status).toBe(200);
    expect(r.html).toContain("В работе");
    expect(r.html).toContain(`KADR-${testOrder.number}`);
  });

  it("открывает карточку заказа", async () => {
    const r = await get(`/admin/orders/${testOrder.id}`, cookies.admin);
    expect(r.status).toBe(200);
    expect(r.html).toContain(`Заказ KADR-${testOrder.number}`);
    expect(r.html).toContain("Смоук-Герой");
    expect(r.html).toContain("Черновик: клиент ещё заполняет мастер");
  });

  it("в оплаченном заказе видит расходы, чат с Claude и редактор сцен", async () => {
    const r = await get(`/admin/orders/${paidOrder.id}`, cookies.admin);
    expect(r.status).toBe(200);
    for (const text of ["Расходы по заказу", "Промпт заказа", "Снимка пока нет", "Чат с Claude", "Переписки пока нет", "Сцены", "Сцена 3", "ещё не написана", "Кадры и видео", "Генераций пока нет", "Higgsfield не настроен"]) {
      expect(r.html, text).toContain(text);
    }
    expect(r.html).not.toContain("Сцена 4");
  });

  it("гость к чату не попадает", async () => {
    const res = await fetch(`${BASE}/admin/orders/${paidOrder.id}/chat`, { method: "POST", body: "{}", redirect: "manual" });
    expect([307, 404]).toContain(res.status);
  });

  it("webhook Higgsfield без подписи или с чужой подписью — 401", async () => {
    const body = JSON.stringify({ request_id: "req_fake", status: "completed", payload: { images: [{ url: "https://example.com/x.jpg" }] } });
    const unsigned = await fetch(`${BASE}/api/higgsfield/webhook`, { method: "POST", body });
    expect(unsigned.status).toBe(401);
    const forged = await fetch(`${BASE}/api/higgsfield/webhook`, {
      method: "POST",
      body,
      headers: { "webhook-id": "msg_1", "webhook-timestamp": String(Math.floor(Date.now() / 1000)), "webhook-signature": "v1,AAAA" },
    });
    expect(forged.status).toBe(401);
  });

  it("несуществующий заказ в админке — 404", async () => {
    const r = await get("/admin/orders/00000000-0000-0000-0000-000000000000", cookies.admin);
    expect(r.html).not.toContain("Заказ KADR-");
    expect(r.html).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  it("открывает справочники", async () => {
    const r = await get("/admin/settings", cookies.admin);
    expect(r.status).toBe(200);
    // Название стиля — из базы: админ может его переименовать.
    const { data: style } = await admin.from("styles").select("name").order("sort").limit(1).single();
    for (const text of ["Реквизиты Kaspi", "Цены, ₸", "Параметры", "Стили", style!.name, "Системный промпт Claude", "Модель видео (Higgsfield)", "Kling 3.0 Pro 1080p"]) {
      expect(r.html, text).toContain(text);
    }
  });

  // Две отдельные проверки: первая сборка каждой страницы в dev занимает время.
  it("открывает лист ожидания", async () => {
    const page = await get("/admin/waitlist", cookies.admin);
    expect(page.status).toBe(200);
    expect(page.html).toContain("За 7 дней");
  });

  it("скачивает CSV листа ожидания", async () => {
    const csv = await get("/admin/waitlist/csv", cookies.admin);
    expect(csv.status).toBe(200);
    expect(csv.type).toContain("text/csv");
    expect(csv.html.replace(/^\uFEFF/, "").split("\r\n")[0]).toBe("email,created_at");
  });

  it("при закрытых заказах может начать заказ", async () => {
    const r = await get("/orders/new", cookies.admin);
    expect(r.status).toBe(200);
    expect(r.html).toContain("Начать");
    expect(r.html).not.toContain("Скоро откроем заказы");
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
