import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

// Клиент Supabase для браузера: работает от имени вошедшего пользователя,
// всё ограничено политиками RLS.
export function createClient() {
  return createBrowserClient<Database>(publicEnv.supabaseUrl(), publicEnv.supabasePublishableKey());
}
