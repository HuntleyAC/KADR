// Проверка задеплоенного сайта под НАСТОЯЩИМ админом из ADMIN_EMAILS (.env.local).
// Сессия создаётся через админский API Supabase (письмо не отправляется)
// и закрывается в конце. Запуск: npm run check:prod [-- https://адрес]
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const site = (process.argv[2] || process.env.PROD_URL || "https://kadr-beta.vercel.app").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const email = (process.env.ADMIN_EMAILS || "").split(",")[0].trim().replace(/^["']+|["']+$/g, "").toLowerCase();
if (!email) throw new Error("ADMIN_EMAILS в .env.local пуст");

const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
if (link.error) throw link.error;

const jar = new Map();
const ssr = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
  },
});
const verified = await ssr.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
if (verified.error) throw verified.error;
const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join("; ");

// Временный клиент (не админ) — проверить, что админка отдаёт ему настоящий 404.
// Удаляется в конце.
const clientEmail = `prod-check-${crypto.randomUUID()}@example.com`;
const clientPassword = `${crypto.randomUUID()}Aa1!`;
const created = await admin.auth.admin.createUser({ email: clientEmail, password: clientPassword, email_confirm: true });
if (created.error) throw created.error;
const clientJar = new Map();
const clientSsr = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  cookies: {
    getAll: () => [...clientJar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => (value ? clientJar.set(name, value) : clientJar.delete(name))),
  },
});
const clientSignIn = await clientSsr.auth.signInWithPassword({ email: clientEmail, password: clientPassword });
if (clientSignIn.error) throw clientSignIn.error;
const clientCookie = [...clientJar].map(([n, v]) => `${n}=${v}`).join("; ");

const results = [];
async function check(name, path, cookieHeader, test, init = {}) {
  const res = await fetch(site + path, { ...init, headers: { ...(cookieHeader ? { cookie: cookieHeader } : {}), ...init.headers }, redirect: "manual" });
  const html = await res.text();
  const ok = test(res, html);
  results.push(ok);
  console.log(`${ok ? "✓" : "✗"} ${name}`);
}

try {
  await check("гость: главная открывается", "/", "", (r, h) => r.status === 200 && h.includes("KADR"));
  await check("гость: на главной кнопка «Оформить заказ» в мастер, листа ожидания нет", "/", "", (r, h) =>
    /<a[^>]*data-testid="hero-order"[^>]*>Оформить заказ<\/a>/.exec(h)?.[0].includes('href="/orders/new"') === true && !h.includes('data-testid="waitlist"'));
  await check("гость: /orders/new без входа — проверка Turnstile и старт мастера (ключи Turnstile заданы)", "/orders/new", "", (r, h) =>
    r.status === 200 && h.includes('data-testid="start-order"') && !h.includes("Проверка от роботов не настроена"));
  // На проде с Partial Prerendering статус уже 200, когда страница вызывает notFound():
  // проверяем, что заказа нет и показана страница «не найдено».
  await check("гость: личная ссылка с неверным токеном — «не найдено», без заказа", `/o/${"0".repeat(64)}`, "", (r, h) =>
    h.includes("NEXT_HTTP_ERROR_FALLBACK;404") && !h.includes("Заказ KADR-") && !h.includes('data-testid="order-status"'));
  const { data: placed } = await admin.from("orders").select("number, access_token").neq("status", "draft").limit(1).maybeSingle();
  if (placed) {
    await check("гость: личная ссылка оформленного заказа открывается без входа", `/o/${placed.access_token}`, "", (r, h) =>
      r.status === 200 && h.includes(`Заказ KADR-${placed.number}`) && h.includes('data-testid="order-status"') && h.includes("noindex"));
  }
  await check("cron очистки без секрета — 401", "/api/cron/purge", "", (r) => r.status === 401);
  await check("гость: из админки — на вход", "/admin", "", (r) => r.status === 307 && (r.headers.get("location") || "").includes("/login"));
  await check("админ: сайт узнаёт сессию", "/", cookie, (r, h) => h.includes(email) && h.includes("Выйти"));
  await check("админ: в шапке есть «Админка» (ADMIN_EMAILS на хостинге верный)", "/", cookie, (r, h) => h.includes('href="/admin"'));
  await check("админ: /admin открывается", "/admin", cookie, (r, h) => h.includes("Вы вошли как"));
  await check("админ: справочники открываются", "/admin/settings", cookie, (r, h) => r.status === 200 && h.includes("Реквизиты Kaspi") && !h.includes("from the server but"));
  await check("админ: лимит расходов свой для каждой длины ролика", "/admin/settings", cookie, (r, h) => h.includes("order_spend_limit_usd_120"));
  await check("админ: лист ожидания выгружается в CSV", "/admin/waitlist/csv", cookie, (r, h) =>
    r.status === 200 && (r.headers.get("content-type") || "").includes("text/csv") && h.replace(/^\uFEFF/, "").startsWith("email,created_at"));
  await check("клиент: /orders/new — мастер заказа (ORDERS_OPEN=true на хостинге)", "/orders/new", clientCookie, (r, h) =>
    r.status === 200 && h.includes("Новый ролик") && h.includes("Начать") && !h.includes('data-testid="waitlist"'));
  await check("клиент: /admin — настоящий 404", "/admin", clientCookie, (r, h) => r.status === 404 && !h.includes("Вы вошли как"));
  await check("клиент: CSV листа ожидания — 404", "/admin/waitlist/csv", clientCookie, (r) => r.status === 404);
  await check("клиент: чат с Claude — 404", "/admin/orders/00000000-0000-4000-8000-000000000000/chat", clientCookie, (r) => r.status === 404, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "проверка" }),
  });
  await check("админ: в справочниках выбор модели видео", "/admin/settings", cookie, (r, h) => h.includes("higgsfield_video_model") && h.includes("Kling 3.0 Pro 1080p"));
  await check("клиент: опрос генераций — 404", "/admin/orders/00000000-0000-4000-8000-000000000000/generations", clientCookie, (r) => r.status === 404, {
    method: "POST",
  });
  // Карточка заказа в работе: блок генераций рендерится без ошибок; без ключа — «Higgsfield не настроен».
  const { data: inWork } = await admin.from("orders").select("id").in("status", ["paid", "scripting", "in_production"]).limit(1).maybeSingle();
  if (inWork) {
    await check("админ: карточка заказа в работе с блоком «Кадры и видео»", `/admin/orders/${inWork.id}`, cookie, (r, h) => {
      const ok = r.status === 200 && h.includes("Кадры и видео") && !h.includes("from the server but");
      console.log(`  Higgsfield на хостинге: ${h.includes("Higgsfield не настроен") ? "не настроен (нет HIGGSFIELD_API_KEY)" : "ключ есть"}`);
      return ok;
    });
  }
  // 401 — и без секрета на хостинге (webhook выключен), и с ним (подписи нет).
  await check("webhook Higgsfield без подписи — 401", "/api/higgsfield/webhook", "", (r) => r.status === 401, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ request_id: "req_check", status: "completed" }),
  });
} finally {
  await ssr.auth.signOut({ scope: "local" });
  await clientSsr.auth.signOut({ scope: "local" });
  await admin.auth.admin.deleteUser(created.data.user.id);
}

const failed = results.filter((ok) => !ok).length;
console.log(failed ? `\n${failed} проверок не прошли на ${site}` : `\nВсё в порядке на ${site}`);
process.exit(failed ? 1 : 0);
