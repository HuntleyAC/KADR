// Публичный адрес сайта для webhook Higgsfield: HIGGSFIELD_WEBHOOK_BASE_URL или адрес
// текущего запроса, если он https (локальный http://localhost до нас не достучится —
// там результат забирает опрос из карточки).
export function webhookBase(headers: Headers): string | null {
  const fromEnv = process.env.HIGGSFIELD_WEBHOOK_BASE_URL?.trim();
  if (fromEnv) return fromEnv;
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  const proto = headers.get("x-forwarded-proto") ?? "http";
  if (!host || proto !== "https") return null;
  return `https://${host}`;
}
