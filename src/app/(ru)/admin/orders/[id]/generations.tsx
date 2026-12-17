import { t } from "@/content";
import { AdminForm } from "@/components/admin-form";
import { confirmGeneration, rejectGeneration, retryGeneration, selectGeneration } from "@/app/(ru)/admin/actions";
import { GenerationsPoller } from "./generations-poller";

const g = t.admin.generations;
const usd = (n: number) => `$${n.toFixed(2)}`;
const ACTIVE = ["queued", "submitting", "in_progress", "downloading"];
const RETRYABLE = ["failed", "nsfw", "canceled"];

export type GenerationItem = {
  id: string;
  scene_number: number;
  kind: string;
  batch_id: string;
  prompt: string;
  status: string;
  estimate_usd: number;
  cost_usd: number | null;
  error: string | null;
  selected: boolean;
  url: string | null;
  file_path: string | null;
};

// Генерации заказа: предложения Claude (ждут кнопки), кадры и видео по сценам.
// configured = false — нет ключа Higgsfield: показываем подпись, кнопки запуска скрыты.
export function Generations({ orderId, items, editable: inWork, configured }: { orderId: string; items: GenerationItem[]; editable: boolean; configured: boolean }) {
  const editable = inWork && configured;
  const proposed = items.filter((i) => i.status === "proposed");
  const batches = [...new Map(proposed.map((i) => [i.batch_id, proposed.filter((p) => p.batch_id === i.batch_id)])).values()];
  const made = items.filter((i) => i.status !== "proposed");
  const scenes = [...new Set(made.map((i) => i.scene_number))].sort((a, b) => a - b);
  const active = configured && items.some((i) => ACTIVE.includes(i.status));

  return (
    <section className="flex flex-col gap-4" data-testid="generations">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{g.title}</h2>
        <p className="text-sm text-zinc-500">{g.lead}</p>
      </div>
      {!configured && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300" data-testid="higgsfield-off">
          {g.off}
        </p>
      )}
      {active && <GenerationsPoller orderId={orderId} text={g.polling} />}
      {items.length === 0 && <p className="text-zinc-500">{g.empty}</p>}

      {batches.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">{g.proposals}</h3>
          {batches.map((rows) => {
            const first = rows[0];
            const total = rows.reduce((s, r) => s + Number(r.estimate_usd), 0);
            return (
              <div key={first.batch_id} className="flex flex-col gap-2 rounded-xl border border-amber-300 p-4 dark:border-amber-700" data-testid="generation-proposal">
                <p className="font-medium">
                  {g.proposal(first.scene_number, first.kind as "keyframe" | "video", rows.length)} · <span data-testid="proposal-estimate">{g.estimate(usd(total))}</span>
                </p>
                <p className="line-clamp-3 font-mono text-xs text-zinc-500">{first.prompt}</p>
                {inWork && (
                  <div className="flex flex-wrap gap-3">
                    {editable && <AdminForm action={confirmGeneration.bind(null, orderId, first.batch_id)} submit={g.confirm} testId="confirm-generation" />}
                    <AdminForm action={rejectGeneration.bind(null, orderId, first.batch_id)} submit={g.reject} testId="reject-generation" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {scenes.map((n) => (
        <div key={n} className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800" data-testid={`generations-scene-${n}`}>
          <h3 className="font-semibold">{g.scene(n)}</h3>
          {(["keyframe", "video"] as const).map((kind) => {
            const rows = made.filter((i) => i.scene_number === n && i.kind === kind);
            if (!rows.length) return null;
            return (
              <div key={kind} className="flex flex-col gap-2">
                <p className="text-sm font-medium">{kind === "keyframe" ? g.keyframes : g.videos}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {rows.map((r) => (
                    <GenerationCard key={r.id} orderId={orderId} item={r} editable={inWork} configured={configured} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

function GenerationCard({ orderId, item, editable, configured }: { orderId: string; item: GenerationItem; editable: boolean; configured: boolean }) {
  const done = item.status === "completed";
  return (
    <div
      className={`flex flex-col gap-2 rounded-lg border p-2 ${item.selected ? "border-green-600" : "border-zinc-200 dark:border-zinc-800"}`}
      data-testid="generation"
      data-kind={item.kind}
      data-status={item.status}
      data-selected={item.selected ? "true" : "false"}
    >
      {done && item.url ? (
        item.kind === "video" ? (
          <video src={item.url} controls preload="metadata" className="aspect-video w-full rounded bg-black" />
        ) : (
          // Подписанная ссылка на час — next/image тут не нужен.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.url} alt="" className="aspect-video w-full rounded object-cover" />
        )
      ) : (
        <div className="flex aspect-video w-full items-center justify-center rounded bg-zinc-100 text-sm text-zinc-500 dark:bg-zinc-900">
          {done ? g.noFile : (g.status[item.status] ?? item.status)}
        </div>
      )}
      <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span data-testid="generation-status">{g.status[item.status] ?? item.status}</span>
        <span data-testid="generation-cost">{done ? g.cost(usd(Number(item.cost_usd ?? item.estimate_usd))) : g.estimate(usd(Number(item.estimate_usd)))}</span>
      </p>
      {item.error && <p className="text-xs text-red-600">{item.error}</p>}
      {item.selected && <p className="text-sm font-medium text-green-700 dark:text-green-400">{g.selected}</p>}
      {editable && done && !item.selected && (
        <AdminForm action={selectGeneration.bind(null, orderId, item.id)} submit={g.select} testId="select-generation" />
      )}
      {editable && configured && RETRYABLE.includes(item.status) && (
        <AdminForm action={retryGeneration.bind(null, orderId, item.id)} submit={g.retry} testId="retry-generation" />
      )}
    </div>
  );
}
