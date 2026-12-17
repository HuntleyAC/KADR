import { t } from "@/content";
import { AdminForm } from "@/components/admin-form";
import { inputClass } from "@/components/input-class";
import { formatKzt } from "@/lib/orders/format";
import { raiseSpendLimit, saveScene } from "@/app/(ru)/admin/actions";
import type { Spend } from "@/lib/claude/engine";

const s = t.admin.scenes;
const k = t.admin.costs;

type Scene = {
  number: number;
  description: string;
  prompt: string;
  voiceover_text: string;
  overlay_text: string;
  hero_ids: string[];
  updated_by: string;
  updated_at: string;
};

// Редактор сцен: по форме на каждую 10-секундную сцену.
export function ScenesEditor({
  orderId,
  count,
  scenes,
  heroes,
  editable,
}: {
  orderId: string;
  count: number;
  scenes: Scene[];
  heroes: { id: string; name: string }[];
  editable: boolean;
}) {
  const labels = { description: s.description, prompt: s.prompt, voiceover_text: s.voiceover, overlay_text: s.overlay };
  return (
    <section className="flex flex-col gap-4" data-testid="scenes">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{s.title}</h2>
        <p className="text-sm text-zinc-500">{s.lead(count)}</p>
      </div>
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
        const scene = scenes.find((x) => x.number === n);
        return (
          // key с датой правки: после ответа Claude форма показывает новые значения.
          <div key={`${n}-${scene?.updated_at ?? "new"}`} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800" data-testid={`scene-${n}`}>
            <p className="mb-3 flex items-baseline justify-between gap-2">
              <span className="font-semibold">{s.scene(n)}</span>
              <span className="text-xs text-zinc-500" data-testid="scene-source">
                {scene ? (scene.updated_by === "claude" ? s.byClaude : s.byAdmin) : s.notYet}
              </span>
            </p>
            <fieldset disabled={!editable} className="contents">
              <AdminForm action={saveScene.bind(null, orderId, n)} labels={labels}>
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium">{s.description}</span>
                  <textarea name="description" defaultValue={scene?.description ?? ""} rows={2} className={inputClass} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium">{s.prompt}</span>
                  <textarea name="prompt" defaultValue={scene?.prompt ?? ""} rows={4} className={`${inputClass} font-mono text-sm`} />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-sm font-medium">{s.voiceover}</span>
                    <textarea name="voiceover_text" defaultValue={scene?.voiceover_text ?? ""} rows={2} className={inputClass} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-sm font-medium">{s.overlay}</span>
                    <textarea name="overlay_text" defaultValue={scene?.overlay_text ?? ""} rows={2} className={inputClass} />
                  </label>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-medium">{s.heroes}</span>
                  <div className="flex flex-wrap gap-4">
                    {heroes.map((h) => (
                      <label key={h.id} className="flex items-center gap-2">
                        <input type="checkbox" name="hero_ids" value={h.id} defaultChecked={scene?.hero_ids.includes(h.id) ?? false} />
                        <span>{h.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </AdminForm>
            </fieldset>
          </div>
        );
      })}
    </section>
  );
}

const usd = (n: number) => `$${n.toFixed(2)}`;
const num = (n: number) => n.toLocaleString("ru-RU");

// Сводка расходов: Claude и Higgsfield отдельно, всего в $ и ₸, лимит.
export function CostSummary({ orderId, spend, rate, proposedUsd = 0 }: { orderId: string; spend: Spend; rate: number | null; proposedUsd?: number }) {
  const over = spend.totalUsd >= spend.limitUsd;
  // Предложения Claude вместе с уже идущими генерациями не влезают в лимит.
  const needMore = !over && proposedUsd > 0 && spend.totalUsd + spend.committedUsd + proposedUsd > spend.limitUsd + 1e-9;
  const base = spend.limitUsd - spend.extraUsd;
  const inputAll = spend.tokens.input + spend.tokens.cacheRead + spend.tokens.cacheWrite;
  const cachePct = inputAll ? Math.round((spend.tokens.cacheRead / inputAll) * 100) : 0;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800" data-testid="costs">
      <h2 className="text-xl font-semibold">{k.title}</h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
        <div>
          <dt className="text-sm text-zinc-500">{k.claude}</dt>
          <dd className="text-lg font-semibold" data-testid="cost-claude">{usd(spend.claudeUsd)}</dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-500">{k.higgsfield}</dt>
          <dd className="text-lg font-semibold" data-testid="cost-higgsfield">{usd(spend.higgsfieldUsd)}</dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-500">{k.total}</dt>
          <dd className="text-lg font-semibold" data-testid="cost-total">
            {usd(spend.totalUsd)}
            {rate !== null && <span className="block text-sm font-normal text-zinc-500">{k.inKzt(formatKzt(Math.round(spend.totalUsd * rate)))}</span>}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-500">{k.limit}</dt>
          <dd className={`text-lg font-semibold ${over ? "text-red-600" : ""}`} data-testid="cost-limit">{usd(spend.limitUsd)}</dd>
        </div>
      </dl>
      <p className="text-xs text-zinc-500">
        {k.tokens(num(spend.tokens.input), num(spend.tokens.output), num(spend.tokens.cacheRead), num(spend.tokens.cacheWrite))}
        {inputAll > 0 && <> · {k.cacheShare(cachePct)}</>}
      </p>
      {rate === null && <p className="text-xs text-zinc-500">{k.noRate}</p>}
      {spend.unknownCost && <p className="text-sm text-amber-700 dark:text-amber-400">{k.unknownCost}</p>}
      {spend.committedUsd > 0 && <p className="text-sm text-zinc-500" data-testid="cost-committed">{k.committed(usd(spend.committedUsd))}</p>}
      {(over || needMore) && (
        <AdminForm action={raiseSpendLimit.bind(null, orderId)} submit={k.raise(usd(base))} confirmText={k.raiseConfirm} testId="raise-limit">
          <p className="text-sm text-red-600">{over ? k.overLimit : k.needMore}</p>
        </AdminForm>
      )}
    </section>
  );
}
