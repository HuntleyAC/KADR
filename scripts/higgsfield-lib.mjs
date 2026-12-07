// Минимальный клиент Higgsfield для скриптов шага 1 фазы 5 (цены и сравнение моделей).
// Эндпоинты — из docs.higgsfield.ai (2026-12-07). Ключ — из .env.local, в вывод не попадает.
export const API = "https://api.higgsfield.ai";

// Ключ из консоли Higgsfield — одна строка «id:secret»; в заголовке: Authorization: Key <ключ>.
export function auth() {
  const key = process.env.HIGGSFIELD_API_KEY?.trim();
  if (!key) {
    console.error("Нет HIGGSFIELD_API_KEY в .env.local.");
    process.exit(1);
  }
  return { Authorization: `Key ${key}` };
}

export async function hf(method, path, body, extraHeaders = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { ...auth(), ...(body ? { "content-type": "application/json" } : {}), ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* не JSON */
  }
  return { status: res.status, ok: res.ok, json, text: text.slice(0, 500) };
}

// Оценка стоимости: POST /estimate/{endpoint} с тем же телом, что и генерация.
export async function estimate(endpoint, body) {
  const r = await hf("POST", `/estimate/${endpoint}`, body);
  if (r.ok && r.json?.usd !== undefined) return { usd: Number(r.json.usd) };
  // Видео-модели отвечают не суммой, а описанием тарифа «$ за секунду».
  if (r.ok && r.json?.type === "description") return { tariff: r.json.pricing_description };
  return { error: `${r.status} ${r.text}` };
}

// Загрузить файл в Higgsfield: временная ссылка (1 ч) → PUT → public_url.
export async function upload(buffer, contentType) {
  const r = await hf("POST", "/files/generate-upload-url", { content_type: contentType });
  if (!r.ok) throw new Error(`upload url: ${r.status} ${r.text}`);
  const put = await fetch(r.json.upload_url, { method: "PUT", headers: r.json.upload_headers ?? { "content-type": contentType }, body: buffer });
  if (!put.ok) throw new Error(`upload PUT: ${put.status}`);
  return r.json.public_url;
}

// Отправить генерацию и дождаться конца опросом (2 с → 10 с).
export async function run(endpoint, body) {
  const r = await hf("POST", `/${endpoint}`, body, { "Hf-Expires-After": "3600" });
  if (!r.ok) throw new Error(`${endpoint}: ${r.status} ${r.text}`);
  const id = r.json.request_id;
  console.log(`  задача ${id} отправлена`);
  let delay = 2000;
  let failures = 0;
  for (;;) {
    await new Promise((ok) => setTimeout(ok, delay));
    delay = Math.min(delay * 1.5, 10_000);
    // Опрос статуса ничего не тратит — сетевой сбой просто повторяем.
    const s = await hf("GET", `/requests/${id}/status`).catch((e) => ({ ok: false, status: 0, text: e.message }));
    if (!s.ok && (s.status === 0 || s.status >= 500) && ++failures <= 10) continue;
    if (!s.ok) throw new Error(`status ${id}: ${s.status} ${s.text}`);
    failures = 0;
    if (["completed", "failed", "nsfw", "canceled"].includes(s.json.status)) return { id, ...s.json };
  }
}

export async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
