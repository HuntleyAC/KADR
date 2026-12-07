import { Webhook } from "standardwebhooks";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleResult, pumpQueue } from "@/lib/higgsfield/generations";
import type { HiggsfieldResult, HiggsfieldStatus } from "@/lib/higgsfield/client";
import { webhookBase } from "@/lib/higgsfield/webhook-base";

// Скачивание видео (до ~15 МБ) и загрузка в Storage.
export const maxDuration = 300;

const STATUSES: HiggsfieldStatus[] = ["queued", "in_progress", "completed", "failed", "nsfw", "canceled"];

// Webhook Higgsfield о готовности генерации. Подпись — по стандарту Standard Webhooks,
// секрет HIGGSFIELD_WEBHOOK_SECRET. Без секрета или с неверной подписью — 401.
// Повторная доставка того же события ничего не меняет: handleResult идемпотентен.
export async function POST(request: Request) {
  const secret = process.env.HIGGSFIELD_WEBHOOK_SECRET?.trim();
  if (!secret) return new Response("Webhook disabled", { status: 401 });

  const raw = await request.text();
  let body: unknown;
  try {
    body = new Webhook(secret).verify(raw, {
      "webhook-id": request.headers.get("webhook-id") ?? "",
      "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
      "webhook-signature": request.headers.get("webhook-signature") ?? "",
    });
  } catch {
    return new Response("Bad signature", { status: 401 });
  }

  const result = parseResult(body);
  if (!result) return new Response("Bad payload", { status: 400 });

  const admin = createAdminClient();
  try {
    const outcome = await handleResult(admin, result);
    // Освободилось место — отправить следующие задачи из очереди.
    if (outcome === "completed" || outcome === "failed") await pumpQueue(admin, webhookBase(request.headers));
  } catch (e) {
    console.error("higgsfield webhook failed:", e instanceof Error ? e.message : e);
    // 500 — Higgsfield повторит доставку позже.
    return new Response("Error", { status: 500 });
  }
  return new Response("ok");
}

// Конверт события: { request_id, status, error?, payload? } — файлы в payload
// (или прямо в конверте, как в ответе на запрос статуса).
function parseResult(body: unknown): HiggsfieldResult | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const payload = (b.payload && typeof b.payload === "object" ? b.payload : {}) as Record<string, unknown>;
  const id = b.request_id ?? payload.request_id;
  const status = b.status ?? payload.status;
  if (typeof id !== "string" || !STATUSES.includes(status as HiggsfieldStatus)) return null;
  const pick = (k: string) => payload[k] ?? b[k];
  return {
    request_id: id,
    status: status as HiggsfieldStatus,
    error: typeof pick("error") === "string" ? (pick("error") as string) : null,
    images: Array.isArray(pick("images")) ? (pick("images") as { url: string }[]) : undefined,
    video: (pick("video") as { url: string } | null | undefined) ?? null,
  };
}
