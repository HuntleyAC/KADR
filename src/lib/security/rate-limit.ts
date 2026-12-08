import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipHash } from "./ip-hash";

// Сколько раз в час с одного IP можно:
//   session — начать заказ без входа (анонимная сессия);
//   draft   — создать черновик;
//   photo   — загрузить фото героя.
// Админа лимиты не касаются.
export const RATE_LIMITS = { session: 10, draft: 10, photo: 60 } as const;
export type RateBucket = keyof typeof RATE_LIMITS;

// IP клиента. На Vercel x-forwarded-for ставит сама платформа (подделку из
// запроса она перезаписывает); локально — адрес next dev или «unknown».
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
}

// true — можно (попытка засчитана). При ошибке базы — false: лучше отказать, чем пропустить спам.
export async function takeRateLimit(bucket: RateBucket, ip: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("rate_limit_take", {
    p_bucket: bucket,
    p_ip_hash: ipHash(ip),
    p_limit: RATE_LIMITS[bucket],
    p_window: "1 hour",
  });
  if (error) {
    console.error("rate_limit_take failed:", error.message);
    return false;
  }
  return data === true;
}
