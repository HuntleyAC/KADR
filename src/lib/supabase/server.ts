import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

// Клиент Supabase для серверных компонентов, server actions и route handlers.
// Работает от имени вошедшего пользователя (сессия в cookie) — тоже под RLS.
export async function createClient() {
  // Сессия — данные конкретного запроса. connection() говорит Next.js не
  // рендерить этот код заранее (Partial Prefetching делает это даже при
  // доступных cookie): Supabase проверяет срок токена через Date.now(),
  // а такое значение нельзя вычислять заранее.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(publicEnv.supabaseUrl(), publicEnv.supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Серверный компонент не может писать cookie — это нормально:
          // сессию обновляет proxy.ts на каждом запросе.
        }
      },
    },
  });
}
