// Генерации Higgsfield по сценам заказа: предложение Claude → подтверждение админа →
// очередь → Higgsfield → файл в Storage. Статусы — в миграции 20261208090000_generations.sql.
//
// Без "server-only": клиент базы (секретный ключ) передаётся параметром — так модуль
// проверяют тесты с заглушкой Higgsfield. Вызывать ТОЛЬКО после проверки админа
// (действия админки, route handlers) или из подписанного webhook.
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { COMMITTED_STATUSES, getSpend, WORK_STATUSES } from "@/lib/spend";
import { deleteRequest, downloadFile, getStatus, HiggsfieldError, higgsfieldConfigured, submit, uploadFile, type HiggsfieldResult } from "./client";
import { estimateKeyframeUsd, estimateVideoUsd, IMAGE_MODEL, MAX_REFERENCES, parseVideoModel, VIDEO_MODELS, type VideoModelId } from "./models";

type Admin = SupabaseClient<Database>;
export type Generation = Database["public"]["Tables"]["generations"]["Row"];

export const BUCKET = "generations";
// Одновременно у Higgsfield — не больше стольких наших задач; остальные ждут в queued.
// Если очередь аккаунта всё же заполнена (429), задача тоже возвращается в queued.
export const MAX_IN_FLIGHT = 8;
const PHOTO_MAX_PX = 1568;
const FINISHED = ["completed", "failed", "nsfw", "canceled", "rejected"];

// --- Настройки -------------------------------------------------------------------

export async function generationSettings(admin: Admin) {
  const { data } = await admin
    .from("settings")
    .select("key, value")
    .in("key", ["default_keyframe_variants", "default_video_takes", "higgsfield_video_model"]);
  const m = new Map((data ?? []).map((r) => [r.key, r.value]));
  const num = (k: string, d: number) => (typeof m.get(k) === "number" ? (m.get(k) as number) : d);
  return {
    keyframes: num("default_keyframe_variants", 4),
    takes: num("default_video_takes", 2),
    videoModel: parseVideoModel(m.get("higgsfield_video_model")),
  };
}

// --- Предложения Claude (деньги не тратят) ---------------------------------------

type Proposal = { ok: true; batchId: string; count: number; estimateUsd: number; summary: string } | { ok: false; error: string };

async function loadScene(admin: Admin, orderId: string, scene: number) {
  const { data } = await admin.from("scenes").select("number, prompt, hero_ids").eq("order_id", orderId).eq("number", scene).maybeSingle();
  return data;
}

// Герои сцены и их фото по порядку — референсы кадра (не больше 10).
async function sceneReferences(admin: Admin, orderId: string, heroIds: string[]) {
  const { data: heroes } = await admin
    .from("heroes")
    .select("id, name, sort, created_at, hero_photos(storage_path, created_at)")
    .eq("order_id", orderId)
    .in("id", heroIds.length ? heroIds : ["00000000-0000-0000-0000-000000000000"]);
  const ordered = (heroes ?? []).sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at));
  const refs: { heroName: string; path: string }[] = [];
  for (const h of ordered) {
    const photos = [...h.hero_photos].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.storage_path.localeCompare(b.storage_path));
    for (const p of photos) if (refs.length < MAX_REFERENCES) refs.push({ heroName: h.name, path: p.storage_path });
  }
  return refs;
}

// «Фото 1–2 — Арсений; фото 3 — Асель» — чтобы модель знала, чьё лицо где.
function referenceNote(refs: { heroName: string }[]) {
  if (!refs.length) return "";
  const groups: { name: string; from: number; to: number }[] = [];
  refs.forEach((r, i) => {
    const last = groups.at(-1);
    if (last && last.name === r.heroName) last.to = i + 1;
    else groups.push({ name: r.heroName, from: i + 1, to: i + 1 });
  });
  const list = groups.map((g) => `${g.from === g.to ? `photo ${g.from}` : `photos ${g.from}-${g.to}`}: ${g.name}`).join("; ");
  return `\n\nReference photos (${list}). Each character must look exactly like the person in their reference photos: same face, hair and features; keep the film style.`;
}

export async function proposeKeyframes(admin: Admin, o: { orderId: string; scene: number; count: number; createdBy: string }): Promise<Proposal> {
  const scene = await loadScene(admin, o.orderId, o.scene);
  if (!scene?.prompt.trim()) return { ok: false, error: `У сцены ${o.scene} нет промпта — сначала сохрани её через update_scenes.` };
  const refs = await sceneReferences(admin, o.orderId, scene.hero_ids);
  const prompt = scene.prompt.trim() + referenceNote(refs);
  const each = await estimateKeyframeUsd(prompt, refs.length);
  const batchId = randomUUID();
  const rows = Array.from({ length: o.count }, () => ({
    order_id: o.orderId,
    scene_number: o.scene,
    kind: "keyframe",
    batch_id: batchId,
    model: IMAGE_MODEL.id,
    prompt,
    params: { hero_ids: scene.hero_ids, reference_count: refs.length },
    estimate_usd: each,
    created_by: o.createdBy,
  }));
  const { error } = await admin.from("generations").insert(rows);
  if (error) throw error;
  const total = round(each * o.count);
  return {
    ok: true,
    batchId,
    count: o.count,
    estimateUsd: total,
    summary: `Предложено ${o.count} вариант(а) кадра сцены ${o.scene} (${IMAGE_MODEL.label}, ${refs.length} фото героев референсами), оценка $${total.toFixed(2)}. Админ запустит генерацию кнопкой в карточке заказа.`,
  };
}

export async function proposeVideos(
  admin: Admin,
  o: { orderId: string; scene: number; count: number; motionPrompt: string; createdBy: string },
): Promise<Proposal> {
  const { data: keyframe } = await admin
    .from("generations")
    .select("id")
    .eq("order_id", o.orderId)
    .eq("scene_number", o.scene)
    .eq("kind", "keyframe")
    .eq("selected", true)
    .maybeSingle();
  if (!keyframe) return { ok: false, error: `У сцены ${o.scene} нет выбранного кадра. Видео делается из кадра, который выбрал админ.` };
  const prompt = o.motionPrompt.trim();
  if (!prompt) return { ok: false, error: "Нужен промпт движения (motion_prompt)." };
  const { videoModel } = await generationSettings(admin);
  const each = await estimateVideoUsd(videoModel, prompt);
  const batchId = randomUUID();
  const rows = Array.from({ length: o.count }, () => ({
    order_id: o.orderId,
    scene_number: o.scene,
    kind: "video",
    batch_id: batchId,
    model: videoModel,
    prompt,
    source_id: keyframe.id,
    estimate_usd: each,
    created_by: o.createdBy,
  }));
  const { error } = await admin.from("generations").insert(rows);
  if (error) throw error;
  const total = round(each * o.count);
  return {
    ok: true,
    batchId,
    count: o.count,
    estimateUsd: total,
    summary: `Предложено ${o.count} дубл(я) видео сцены ${o.scene} (${VIDEO_MODELS[videoModel].label}, 10 с), оценка $${total.toFixed(2)}. Админ запустит генерацию кнопкой в карточке заказа.`,
  };
}

// --- Действия админа -------------------------------------------------------------

export type ActionResult = { ok: true } | { ok: false; error: "not_found" | "status" | "limit" | "not_ready" | "off" };

async function orderInWork(admin: Admin, orderId: string) {
  const { data } = await admin.from("orders").select("status").eq("id", orderId).maybeSingle();
  return Boolean(data && (WORK_STATUSES as readonly string[]).includes(data.status));
}

// Хватит ли лимита: потрачено + уже идущие генерации + новые.
async function fitsLimit(admin: Admin, orderId: string, extraUsd: number) {
  const s = await getSpend(admin, orderId);
  return s.totalUsd + s.committedUsd + extraUsd <= s.limitUsd + 1e-9;
}

export async function confirmBatch(admin: Admin, orderId: string, batchId: string, webhookBase?: string | null): Promise<ActionResult> {
  if (!higgsfieldConfigured()) return { ok: false, error: "off" };
  if (!(await orderInWork(admin, orderId))) return { ok: false, error: "status" };
  const { data: rows } = await admin.from("generations").select("id, estimate_usd").eq("order_id", orderId).eq("batch_id", batchId).eq("status", "proposed");
  if (!rows?.length) return { ok: false, error: "not_found" };
  const total = rows.reduce((s, r) => s + Number(r.estimate_usd), 0);
  if (!(await fitsLimit(admin, orderId, total))) return { ok: false, error: "limit" };
  const { error } = await admin.from("generations").update({ status: "queued" }).eq("order_id", orderId).eq("batch_id", batchId).eq("status", "proposed");
  if (error) throw error;
  await pumpQueue(admin, webhookBase);
  return { ok: true };
}

export async function rejectBatch(admin: Admin, orderId: string, batchId: string): Promise<ActionResult> {
  const { error } = await admin.from("generations").update({ status: "rejected" }).eq("order_id", orderId).eq("batch_id", batchId).eq("status", "proposed");
  if (error) throw error;
  return { ok: true };
}

// «Повторить» неудачную генерацию — та же задача заново (с проверкой лимита).
export async function retryGeneration(admin: Admin, orderId: string, id: string, webhookBase?: string | null): Promise<ActionResult> {
  if (!higgsfieldConfigured()) return { ok: false, error: "off" };
  if (!(await orderInWork(admin, orderId))) return { ok: false, error: "status" };
  const { data: g } = await admin.from("generations").select("status, estimate_usd").eq("id", id).eq("order_id", orderId).maybeSingle();
  if (!g || !["failed", "nsfw", "canceled"].includes(g.status)) return { ok: false, error: "not_found" };
  if (!(await fitsLimit(admin, orderId, Number(g.estimate_usd)))) return { ok: false, error: "limit" };
  await admin.from("generations").update({ status: "queued", error: null, job_id: null }).eq("id", id).in("status", ["failed", "nsfw", "canceled"]);
  await pumpQueue(admin, webhookBase);
  return { ok: true };
}

export async function selectGeneration(admin: Admin, orderId: string, id: string): Promise<ActionResult> {
  const { data: g } = await admin.from("generations").select("status").eq("id", id).eq("order_id", orderId).maybeSingle();
  if (!g) return { ok: false, error: "not_found" };
  if (g.status !== "completed") return { ok: false, error: "not_ready" };
  const { error } = await admin.rpc("select_generation", { p_id: id });
  if (error) throw error;
  return { ok: true };
}

// --- Очередь и отправка в Higgsfield -------------------------------------------------

export function webhookUrl(base?: string | null) {
  // Webhook — только если есть секрет подписи (иначе его нечем проверить) и публичный адрес.
  if (!base || !process.env.HIGGSFIELD_WEBHOOK_SECRET?.trim()) return null;
  return `${base.replace(/\/$/, "")}/api/higgsfield/webhook`;
}

async function loadJpeg(admin: Admin, bucket: string, path: string) {
  const { data, error } = await admin.storage.from(bucket).download(path);
  if (error || !data) throw new Error(`storage download ${bucket}/${path}: ${error?.message}`);
  return sharp(Buffer.from(await data.arrayBuffer()))
    .rotate()
    .resize({ width: PHOTO_MAX_PX, height: PHOTO_MAX_PX, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function requestBody(admin: Admin, g: Generation) {
  if (g.kind === "keyframe") {
    const heroIds = ((g.params as { hero_ids?: string[] }).hero_ids ?? []) as string[];
    const refs = await sceneReferences(admin, g.order_id, heroIds);
    const urls: string[] = [];
    for (const r of refs) urls.push(await uploadFile(await loadJpeg(admin, "hero-photos", r.path), "image/jpeg"));
    return { endpoint: IMAGE_MODEL.endpoint, body: IMAGE_MODEL.body(g.prompt, urls) };
  }
  const model = VIDEO_MODELS[g.model as VideoModelId];
  if (!model) throw new Error(`Неизвестная модель видео ${g.model}`);
  const { data: source } = await admin.from("generations").select("file_path").eq("id", g.source_id ?? "").maybeSingle();
  if (!source?.file_path) throw new Error("Нет файла кадра для видео");
  const url = await uploadFile(await loadJpeg(admin, BUCKET, source.file_path), "image/jpeg");
  return { endpoint: model.endpoint, body: model.body(url, g.prompt) };
}

function friendlyError(e: unknown) {
  if (e instanceof HiggsfieldError) {
    if (e.code === "not_enough_credits") return "На балансе Higgsfield не хватает денег. Пополните баланс API и нажмите «Повторить».";
    if (e.status === 401) return "Ключ Higgsfield не подходит — проверьте HIGGSFIELD_API_KEY.";
    if (e.status === 422 || e.status === 400) return `Higgsfield не принял запрос: ${e.message.slice(0, 200)}`;
  }
  return `Ошибка: ${e instanceof Error ? e.message.slice(0, 200) : String(e)}`;
}

// Отправить в Higgsfield всё, что ждёт в очереди и помещается в лимит одновременных задач.
export async function pumpQueue(admin: Admin, webhookBase?: string | null) {
  const { data: claimed, error } = await admin.rpc("claim_generations_to_submit", { p_max_in_flight: MAX_IN_FLIGHT });
  if (error) throw error;
  for (const g of claimed ?? []) {
    try {
      const { endpoint, body } = await requestBody(admin, g);
      // Ключ идемпотентности: та же попытка — та же задача у Higgsfield (без дубля и двойной оплаты).
      const r = await submit(endpoint, body, `${g.id}:${g.attempts}`, webhookUrl(webhookBase));
      await admin.from("generations").update({ status: "in_progress", job_id: r.request_id, error: null }).eq("id", g.id).eq("status", "submitting");
    } catch (e) {
      const retry = e instanceof HiggsfieldError && e.retryable;
      console.error(`higgsfield: submit ${g.id} failed:`, e instanceof Error ? e.message : e);
      await admin
        .from("generations")
        .update({ status: retry ? "queued" : "failed", error: retry ? "Higgsfield занят — задача ждёт в очереди." : friendlyError(e) })
        .eq("id", g.id)
        .eq("status", "submitting");
    }
  }
}

// --- Результат: webhook или опрос ----------------------------------------------------

// Обработать ответ Higgsfield о задаче. Повторный вызов (второй webhook, опрос после
// webhook) ничего не делает: скачивание «занимает» ровно один обработчик.
export async function handleResult(admin: Admin, r: HiggsfieldResult): Promise<"completed" | "failed" | "pending" | "ignored"> {
  if (r.status === "completed") return (await finish(admin, r)) ? "completed" : "ignored";
  if (r.status === "failed" || r.status === "nsfw" || r.status === "canceled") {
    const error =
      r.status === "nsfw"
        ? "Higgsfield отклонил кадр модерацией (деньги не списаны). Поправьте промпт и повторите."
        : r.status === "failed"
          ? `Higgsfield не смог сгенерировать (деньги не списаны)${r.error ? `: ${r.error}` : ""}.`
          : "Задача отменена.";
    const { data } = await admin
      .from("generations")
      .update({ status: r.status, error })
      .eq("job_id", r.request_id)
      .in("status", ["submitting", "in_progress"])
      .select("id");
    return data?.length ? "failed" : "ignored";
  }
  return "pending";
}

async function finish(admin: Admin, r: HiggsfieldResult) {
  const { data: claimed, error } = await admin.rpc("claim_generation_download", { p_job_id: r.request_id });
  if (error) throw error;
  const g = claimed?.[0];
  if (!g) return false;
  try {
    const url = g.kind === "video" ? r.video?.url : r.images?.[0]?.url;
    if (!url) throw new Error("в ответе нет файла");
    const file = await downloadFile(url);
    const ext = g.kind === "video" ? "mp4" : file.contentType.includes("png") ? "png" : file.contentType.includes("webp") ? "webp" : "jpg";
    const contentType = g.kind === "video" ? "video/mp4" : `image/${ext === "jpg" ? "jpeg" : ext}`;
    const path = `${g.order_id}/${g.scene_number}/${g.id}.${ext}`;
    const up = await admin.storage.from(BUCKET).upload(path, file.data, { contentType, upsert: true });
    if (up.error) throw new Error(`storage: ${up.error.message}`);
    const { data: done, error: doneError } = await admin.rpc("complete_generation", { p_id: g.id, p_file_path: path });
    if (doneError) throw doneError;
    // Файл у нас — у Higgsfield он больше не нужен.
    await deleteRequest(r.request_id);
    return Boolean(done);
  } catch (e) {
    // Скачать не вышло — вернуть в in_progress: следующий опрос попробует снова.
    console.error(`higgsfield: download ${g.id} failed:`, e instanceof Error ? e.message : e);
    await admin.from("generations").update({ status: "in_progress", error: "Файл готов, но скачать не получилось — пробую снова." }).eq("id", g.id).eq("status", "downloading");
    return false;
  }
}

// Опрос: спросить Higgsfield о задачах заказа, которые ещё идут, и отправить очередь.
// Запасной путь к webhook (и единственный — локально, где webhook до нас не дойдёт).
export async function pollOrder(admin: Admin, orderId: string, webhookBase?: string | null) {
  if (!higgsfieldConfigured()) return { active: false };
  const { data: rows } = await admin
    .from("generations")
    .select("job_id, status, updated_at")
    .eq("order_id", orderId)
    .in("status", ["in_progress", "downloading"])
    .not("job_id", "is", null);
  for (const g of rows ?? []) {
    try {
      await handleResult(admin, await getStatus(g.job_id!));
    } catch (e) {
      console.error(`higgsfield: status ${g.job_id} failed:`, e instanceof Error ? e.message : e);
    }
  }
  await pumpQueue(admin, webhookBase);
  const { count } = await admin
    .from("generations")
    .select("id", { count: "exact", head: true })
    .eq("order_id", orderId)
    .in("status", [...COMMITTED_STATUSES]);
  return { active: (count ?? 0) > 0 };
}

// --- Файлы ---------------------------------------------------------------------

// Ссылки на файлы для карточки (на час).
export async function signedUrls(admin: Admin, paths: string[]) {
  if (!paths.length) return new Map<string, string>();
  const { data } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

// Удалить файлы генераций заказа. keepSelected — оставить выбранные (после выдачи фильма
// невыбранные дубли не нужны). Записи остаются: в них стоимость для учёта.
export async function deleteGenerationFiles(admin: Admin, orderId: string, opts: { keepSelected: boolean }) {
  let q = admin.from("generations").select("id, file_path").eq("order_id", orderId).not("file_path", "is", null);
  if (opts.keepSelected) q = q.eq("selected", false);
  const { data: rows, error } = await q;
  if (error) throw error;
  if (!rows.length) return { deleted: 0, left: 0 };
  const removed = await admin.storage.from(BUCKET).remove(rows.map((r) => r.file_path!));
  if (removed.error) {
    console.error("deleteGenerationFiles:", removed.error.message);
    return { deleted: 0, left: rows.length };
  }
  const gone = new Set((removed.data ?? []).map((f) => f.name));
  const ids = rows.filter((r) => gone.has(r.file_path!)).map((r) => r.id);
  if (ids.length) await admin.from("generations").update({ file_path: null }).in("id", ids);
  return { deleted: ids.length, left: rows.length - ids.length };
}

export const isFinished = (status: string) => FINISHED.includes(status);
const round = (n: number) => Math.round(n * 10_000) / 10_000;
