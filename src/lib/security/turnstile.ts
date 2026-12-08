import "server-only";

// Cloudflare Turnstile — проверка «не робот» перед созданием анонимной сессии.
// Ключи: NEXT_PUBLIC_TURNSTILE_SITE_KEY (виджет в браузере) и
// TURNSTILE_SECRET_KEY (только сервер). Без секрета проверка не проходит.
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function turnstileConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY?.trim() && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());
}

export async function verifyTurnstile(token: string, ip: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    console.error("TURNSTILE_SECRET_KEY не задан — заказ без входа невозможен");
    return false;
  }
  if (!token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(10_000) });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data.success) console.warn("Turnstile отклонил токен:", data["error-codes"]?.join(",") ?? "");
    return data.success === true;
  } catch (e) {
    console.error("Turnstile недоступен:", e instanceof Error ? e.message : e);
    return false;
  }
}
