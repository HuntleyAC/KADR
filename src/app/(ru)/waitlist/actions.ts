"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

export type WaitlistState = { done?: boolean; error?: "invalidEmail" | "failed" };

const emailSchema = z.email().max(254);

// Запись в лист ожидания доступна и гостю. Таблица закрыта для клиентов,
// поэтому пишем секретным ключом — но только проверенный email и ничего больше.
// Повторная запись того же адреса молча игнорируется (не раскрываем, кто уже в списке).
export async function joinWaitlist(_prev: WaitlistState, formData: FormData): Promise<WaitlistState> {
  const parsed = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { error: "invalidEmail" };

  const { error } = await createAdminClient()
    .from("waitlist")
    .upsert({ email: parsed.data }, { onConflict: "email", ignoreDuplicates: true });
  if (error) {
    console.error("joinWaitlist failed:", error.message);
    return { error: "failed" };
  }
  return { done: true };
}
