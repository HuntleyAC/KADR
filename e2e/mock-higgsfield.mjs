// Заглушка Higgsfield API для e2e и tests/generations.test.ts. Сайт ходит к ней через
// HIGGSFIELD_BASE_URL — настоящий Higgsfield (и деньги) в тестах не участвуют.
//
// Что умеет (форматы — как у api.higgsfield.ai, см. src/lib/higgsfield/client.ts):
//   POST /files/generate-upload-url, PUT /upload/:id     — загрузка фото и кадров;
//   POST /estimate/<endpoint>                            — оценка (кадр — $, видео — тариф);
//   POST /<endpoint>?hf_webhook=…  (Idempotency-Key)     — задача; тот же ключ → та же задача;
//   GET  /requests/:id/status, DELETE /requests/:id      — статус и удаление;
//   GET  /out/:id.(jpg|mp4)                              — готовый файл (считает скачивания).
// Задача готова через MOCK_HF_DELAY_MS (по умолчанию 800 мс). Если указан hf_webhook и задан
// MOCK_HF_WEBHOOK_SECRET — webhook уходит ДВАЖДЫ (подписанный, как Standard Webhooks):
// так проверяется, что повторная доставка не скачивает файл и не считает деньги второй раз.
// Метки в промпте: «[nsfw]» — модерация, «[fail]» — ошибка, «[429]» — первая отправка 429.
// Служебное: GET /__health, GET /__state, POST /__reset.
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import sharp from "sharp";

const PORT = Number(process.env.MOCK_HF_PORT || 3298);
const DELAY = Number(process.env.MOCK_HF_DELAY_MS || 800);
const SECRET = process.env.MOCK_HF_WEBHOOK_SECRET || "";
const BASE = `http://localhost:${PORT}`;

const KEYFRAME = await sharp({ create: { width: 64, height: 36, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();
// Не настоящее видео: содержимое Storage не проверяет, а тестам важен сам файл.
const VIDEO = Buffer.from("mock-mp4-video");

let state;
function reset() {
  state = { jobs: new Map(), byKey: new Map(), uploads: 0, submits: [], downloads: {}, deleted: [], webhooks: [], seen429: new Set() };
}
reset();

const json = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function sign(id, ts, payload) {
  const key = Buffer.from(SECRET.replace(/^whsec_/, ""), "base64");
  return `v1,${createHmac("sha256", key).update(`${id}.${ts}.${payload}`).digest("base64")}`;
}

async function sendWebhook(url, job) {
  const payload = JSON.stringify({ request_id: job.id, status: job.status, error: job.error ?? null, payload: result(job) });
  const id = `msg_${randomUUID()}`;
  const ts = Math.floor(Date.now() / 1000).toString();
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": sign(id, ts, payload) },
      body: payload,
    });
    state.webhooks.push({ job: job.id, status: r.status });
  } catch (e) {
    state.webhooks.push({ job: job.id, status: 0, error: String(e) });
  }
}

function result(job) {
  const base = { request_id: job.id, status: job.status };
  if (job.status !== "completed") return { ...base, error: job.error ?? null };
  return job.kind === "video" ? { ...base, video: { url: `${BASE}/out/${job.id}.mp4` } } : { ...base, images: [{ url: `${BASE}/out/${job.id}.jpg` }] };
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", BASE);
  const path = url.pathname;

  if (req.method === "GET" && path === "/__health") return res.end("ok");
  if (req.method === "POST" && path === "/__reset") {
    reset();
    return res.end("ok");
  }
  if (req.method === "GET" && path === "/__state") {
    return json(res, 200, { ...state, jobs: [...state.jobs.values()], byKey: undefined, seen429: undefined });
  }
  if (req.method === "GET" && path.startsWith("/out/")) {
    const id = path.slice(5).replace(/\.\w+$/, "");
    state.downloads[id] = (state.downloads[id] ?? 0) + 1;
    const video = path.endsWith(".mp4");
    res.writeHead(200, { "content-type": video ? "video/mp4" : "image/jpeg" });
    return res.end(video ? VIDEO : KEYFRAME);
  }
  if (req.method === "PUT" && path.startsWith("/upload/")) {
    await readBody(req);
    state.uploads += 1;
    return res.end();
  }

  // Дальше — API с ключом.
  if (!/^Key \S+:\S+$/.test(req.headers.authorization ?? "")) return json(res, 401, { detail: "Invalid API key" });
  const raw = (await readBody(req)).toString();
  const body = raw ? JSON.parse(raw) : {};

  if (req.method === "POST" && path === "/files/generate-upload-url") {
    const id = randomUUID();
    return json(res, 200, { public_url: `${BASE}/files/${id}.jpg`, upload_url: `${BASE}/upload/${id}`, upload_headers: { "content-type": body.content_type } });
  }
  if (req.method === "POST" && path.startsWith("/estimate/")) {
    const endpoint = path.slice("/estimate/".length);
    if (endpoint.startsWith("xai/")) return json(res, 200, { usd: (0.08 + 0.01 * (body.image_urls?.length ?? 0)).toFixed(3) });
    if (endpoint.startsWith("kling-video/"))
      return json(res, 200, { type: "description", pricing_description: "Kling 3.0 Pro: (sound=off): $0.0962/s, (sound=on): $0.1443/s" });
    if (endpoint.startsWith("bytedance/"))
      return json(res, 200, { type: "description", pricing_description: "Seedance 2.0 per second — 720p: $0.1735, 1080p: $0.4293" });
    return json(res, 404, { detail: "model_not_found" });
  }
  const status = /^\/requests\/([^/]+)\/status$/.exec(path);
  if (req.method === "GET" && status) {
    const job = state.jobs.get(status[1]);
    return job ? json(res, 200, result(job)) : json(res, 404, { detail: "not_found" });
  }
  const del = /^\/requests\/([^/]+)$/.exec(path);
  if (req.method === "DELETE" && del) {
    state.deleted.push(del[1]);
    return json(res, 200, {});
  }
  if (req.method === "POST") {
    const endpoint = path.slice(1);
    const key = req.headers["idempotency-key"] ?? randomUUID();
    const prompt = String(body.prompt ?? "");
    if (prompt.includes("[429]") && !state.seen429.has(prompt)) {
      state.seen429.add(prompt);
      return json(res, 429, { detail: "queue_full" });
    }
    const existing = state.byKey.get(key);
    if (existing) return json(res, 200, { request_id: existing.id, status: existing.status });
    const job = { id: `req_${randomUUID()}`, endpoint, kind: endpoint.startsWith("xai/") ? "keyframe" : "video", status: "queued", prompt, key };
    state.jobs.set(job.id, job);
    state.byKey.set(key, job);
    state.submits.push({ endpoint, key, prompt, body });
    const webhook = url.searchParams.get("hf_webhook");
    setTimeout(() => (job.status = "in_progress"), DELAY / 4);
    setTimeout(async () => {
      if (prompt.includes("[nsfw]")) job.status = "nsfw";
      else if (prompt.includes("[fail]")) {
        job.status = "failed";
        job.error = "mock failure";
      } else job.status = "completed";
      if (webhook && SECRET) {
        await sendWebhook(webhook, job);
        await sendWebhook(webhook, job);
      }
    }, DELAY);
    return json(res, 200, { request_id: job.id, status: "queued" });
  }
  json(res, 404, { detail: "not_found" });
}).listen(PORT, () => console.log(`mock-higgsfield on ${PORT}`));
