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

const results = [];
async function check(name, path, cookieHeader, test) {
  const res = await fetch(site + path, { headers: cookieHeader ? { cookie: cookieHeader } : {}, redirect: "manual" });
  const html = await res.text();
  const ok = test(res, html);
  results.push(ok);
  console.log(`${ok ? "✓" : "✗"} ${name}`);
}

try {
  await check("гость: главная открывается", "/", "", (r, h) => r.status === 200 && h.includes("KADR"));
  await check("гость: из админки — на вход", "/admin", "", (r) => r.status === 307 && (r.headers.get("location") || "").includes("/login"));
  await check("админ: сайт узнаёт сессию", "/", cookie, (r, h) => h.includes(email) && h.includes("Выйти"));
  await check("админ: в шапке есть «Админка» (ADMIN_EMAILS на хостинге верный)", "/", cookie, (r, h) => h.includes('href="/admin"'));
  await check("админ: /admin открывается", "/admin", cookie, (r, h) => h.includes("Вы вошли как"));
} finally {
  await ssr.auth.signOut({ scope: "local" });
}

const failed = results.filter((ok) => !ok).length;
console.log(failed ? `\n${failed} проверок не прошли на ${site}` : `\nВсё в порядке на ${site}`);
process.exit(failed ? 1 : 0);
