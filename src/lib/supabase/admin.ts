import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

// Клиент с СЕКРЕТНЫМ ключом: обходит RLS и видит все данные.
// Использовать только после requireAdmin() или в доверенной серверной логике
// (смена статусов, cron). "server-only" не даст случайно импортировать его в браузер.
export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) throw new Error("Не задана переменная окружения SUPABASE_SECRET_KEY");

  return createClient<Database>(publicEnv.supabaseUrl(), secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
