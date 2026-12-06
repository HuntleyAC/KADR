// Стоимость запроса к Claude по тарифам из настроек (claude_prices_usd_per_mtok).
import { z } from "zod";

const priceSchema = z.object({
  input: z.number().nonnegative(),
  output: z.number().nonnegative(),
  cache_read: z.number().nonnegative(),
  cache_write: z.number().nonnegative(),
});
export type ModelPrice = z.infer<typeof priceSchema>;
export type Prices = Record<string, ModelPrice>;

export function parsePrices(value: unknown): Prices {
  const r = z.record(z.string(), priceSchema).safeParse(value);
  return r.success ? r.data : {};
}

export type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

// null — для модели нет тарифа (стоимость неизвестна, в сводке будет предупреждение).
export function costUsd(usage: TokenUsage, model: string, prices: Prices): number | null {
  const p = prices[model];
  if (!p) return null;
  const perToken = (perMillion: number) => perMillion / 1_000_000;
  const cost =
    usage.input_tokens * perToken(p.input) +
    usage.output_tokens * perToken(p.output) +
    (usage.cache_read_input_tokens ?? 0) * perToken(p.cache_read) +
    (usage.cache_creation_input_tokens ?? 0) * perToken(p.cache_write);
  return Math.round(cost * 1_000_000) / 1_000_000;
}
