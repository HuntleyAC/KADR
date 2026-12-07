// Клиент Higgsfield API (docs.higgsfield.ai, 2026-12-07). Только сервер:
// ключ HIGGSFIELD_API_KEY читается из окружения при каждом вызове.
// Без "server-only" — чтобы его проверяли тесты с заглушкой (HIGGSFIELD_BASE_URL).

export class HiggsfieldError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
  // Повторить позже: сеть, перегрузка, очередь аккаунта заполнена.
  get retryable() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

// Есть ли ключ Higgsfield. Без него генерации выключены (карточка пишет «Higgsfield не настроен»).
export const higgsfieldConfigured = () => Boolean(process.env.HIGGSFIELD_API_KEY?.trim());

const base = () => (process.env.HIGGSFIELD_BASE_URL?.trim() || "https://api.higgsfield.ai").replace(/\/$/, "");

function authHeader() {
  const key = process.env.HIGGSFIELD_API_KEY?.trim();
  if (!key) throw new HiggsfieldError(401, "no_key", "HIGGSFIELD_API_KEY не задан");
  // Ключ из консоли — строка «id:secret».
  return { Authorization: `Key ${key}` };
}

async function call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base() + path, {
      method,
      headers: { ...authHeader(), ...(body ? { "content-type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    throw new HiggsfieldError(0, "network", e instanceof Error ? e.message : "network");
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* не JSON */
  }
  if (!res.ok) {
    const detail = (json as { detail?: unknown } | null)?.detail;
    const code = typeof detail === "string" ? detail : typeof (detail as { code?: unknown })?.code === "string" ? (detail as { code: string }).code : `http_${res.status}`;
    throw new HiggsfieldError(res.status, code, `${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
  }
  return json as T;
}

export type HiggsfieldStatus = "queued" | "in_progress" | "completed" | "failed" | "nsfw" | "canceled";
export type HiggsfieldResult = {
  request_id: string;
  status: HiggsfieldStatus;
  error?: string | null;
  images?: { url: string }[];
  video?: { url: string } | null;
};

// Оценка: картинки — сумма в $, видео — описание тарифа «$ за секунду».
export async function estimate(endpoint: string, body: unknown): Promise<{ usd: number } | { tariff: string }> {
  const r = await call<{ usd?: string | number; type?: string; pricing_description?: string }>("POST", `/estimate/${endpoint}`, body);
  if (r.usd !== undefined) return { usd: Number(r.usd) };
  if (r.type === "description" && r.pricing_description) return { tariff: r.pricing_description };
  throw new HiggsfieldError(200, "estimate_unknown", "Higgsfield не вернул оценку");
}

// Отправить генерацию. Idempotency-Key — повторная отправка не создаст дубль.
// Файлы у Higgsfield храним час: мы скачиваем их сразу и удаляем запрос.
export async function submit(endpoint: string, body: unknown, idempotencyKey: string, webhookUrl?: string | null) {
  const query = webhookUrl ? `?hf_webhook=${encodeURIComponent(webhookUrl)}` : "";
  return call<{ request_id: string; status: HiggsfieldStatus }>("POST", `/${endpoint}${query}`, body, {
    "Idempotency-Key": idempotencyKey,
    "Hf-Expires-After": "3600",
  });
}

export const getStatus = (jobId: string) => call<HiggsfieldResult>("GET", `/requests/${encodeURIComponent(jobId)}/status`);

export async function deleteRequest(jobId: string) {
  await call("DELETE", `/requests/${encodeURIComponent(jobId)}`).catch((e) => console.error("higgsfield: delete request failed:", e.message));
}

// Загрузить файл (фото героя, кадр) → публичная ссылка Higgsfield (файл удаляется у них в течение 7 дней).
export async function uploadFile(data: Buffer, contentType: string): Promise<string> {
  const r = await call<{ public_url: string; upload_url: string; upload_headers?: Record<string, string> }>("POST", "/files/generate-upload-url", {
    content_type: contentType,
  });
  const put = await fetch(r.upload_url, { method: "PUT", headers: r.upload_headers ?? { "content-type": contentType }, body: new Uint8Array(data) });
  if (!put.ok) throw new HiggsfieldError(put.status, "upload_failed", `upload PUT: ${put.status}`);
  return r.public_url;
}

export async function downloadFile(url: string): Promise<{ data: Buffer; contentType: string }> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new HiggsfieldError(res.status, "download_failed", `download: ${res.status}`);
  return { data: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "" };
}
