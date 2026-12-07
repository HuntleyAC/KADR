// Расходы по заказу: Claude (ai_messages) + Higgsfield (generations) и лимит.
// Без "server-only" — используется тестами; клиент базы (секретный ключ) передаётся параметром.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { DEFAULT_SPEND_LIMIT_USD, spendLimitKey } from "@/lib/admin/settings";

type Admin = SupabaseClient<Database>;

// Заказ в работе — после оплаты и до доставки: чат и генерации доступны.
export const WORK_STATUSES = ["paid", "scripting", "in_production"] as const;

// Генерации, за которые деньги уже «обещаны»: подтверждены и ещё не закончились.
export const COMMITTED_STATUSES = ["queued", "submitting", "in_progress", "downloading"] as const;

export type Spend = {
  claudeUsd: number;
  higgsfieldUsd: number;
  totalUsd: number;
  // Оценка генераций, которые уже идут (войдут в расходы, когда закончатся).
  committedUsd: number;
  limitUsd: number;
  extraUsd: number;
  // Есть сообщения модели без тарифа — их стоимость не учтена.
  unknownCost: boolean;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
};

export async function getSpend(admin: Admin, orderId: string): Promise<Spend> {
  const { data: order } = await admin.from("orders").select("duration_sec").eq("id", orderId).maybeSingle();
  const duration = order?.duration_sec ?? 0;
  const [msgs, gens, state, limit] = await Promise.all([
    admin
      .from("ai_messages")
      .select("cost_usd, role, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens")
      .eq("order_id", orderId),
    admin.from("generations").select("status, cost_usd, estimate_usd").eq("order_id", orderId),
    admin.from("order_ai_state").select("spend_limit_extra_usd").eq("order_id", orderId).maybeSingle(),
    // Лимит — свой для длины ролика (Справочники).
    admin.from("settings").select("value").eq("key", spendLimitKey(duration)).maybeSingle(),
  ]);
  if (msgs.error) throw msgs.error;
  if (gens.error) throw gens.error;

  let claudeUsd = 0;
  let unknownCost = false;
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const m of msgs.data) {
    if (m.role !== "assistant") continue;
    if (m.cost_usd === null) unknownCost = true;
    else claudeUsd += Number(m.cost_usd);
    tokens.input += m.input_tokens;
    tokens.output += m.output_tokens;
    tokens.cacheRead += m.cache_read_tokens;
    tokens.cacheWrite += m.cache_write_tokens;
  }

  let higgsfieldUsd = 0;
  let committedUsd = 0;
  for (const g of gens.data) {
    if (g.status === "completed") higgsfieldUsd += Number(g.cost_usd ?? g.estimate_usd);
    else if ((COMMITTED_STATUSES as readonly string[]).includes(g.status)) committedUsd += Number(g.estimate_usd);
  }

  const base = typeof limit.data?.value === "number" ? limit.data.value : (DEFAULT_SPEND_LIMIT_USD[duration] ?? DEFAULT_SPEND_LIMIT_USD[60]);
  const extraUsd = Number(state.data?.spend_limit_extra_usd ?? 0);
  return {
    claudeUsd: round(claudeUsd),
    higgsfieldUsd: round(higgsfieldUsd),
    totalUsd: round(claudeUsd + higgsfieldUsd),
    committedUsd: round(committedUsd),
    limitUsd: base + extraUsd,
    extraUsd,
    unknownCost,
    tokens,
  };
}

const round = (n: number) => Math.round(n * 1_000_000) / 1_000_000;
