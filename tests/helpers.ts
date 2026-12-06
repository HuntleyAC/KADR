// Общее для тестов на настоящем Supabase: временные пользователи и уборка.
// Каждый файл тестов использует свой префикс email, чтобы уборка одного
// файла не удаляла пользователей другого.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SECRET_KEY!;

for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"]) {
  if (!process.env[name]) throw new Error(`Для тестов нужна переменная ${name} в .env.local`);
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient<Database>(url, secretKey, noSession);
export const anon = createClient<Database>(url, publishableKey, noSession);

export type TestUser = { id: string; email: string; db: SupabaseClient<Database> };

// Небольшая картинка PNG 1×1.
export const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

export function testUsers(prefix: string) {
  const runId = randomUUID().slice(0, 8);
  const ids: string[] = [];

  async function make(label: string): Promise<TestUser> {
    const email = `${prefix}-${runId}-${label}@example.com`;
    const password = `${randomUUID()}Aa1!`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    ids.push(data.user.id);

    const db = createClient<Database>(url, publishableKey, noSession);
    const { error: signInError } = await db.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;
    return { id: data.user.id, email, db };
  }

  // Остатки прерванных прогонов этого же файла тестов.
  async function cleanupStale() {
    const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
    if (error) throw error;
    await cleanupUsers(
      data.users.filter((u) => u.email?.startsWith(`${prefix}-`) && u.email.endsWith("@example.com")).map((u) => u.id),
    );
  }

  return { make, cleanupStale, cleanup: () => cleanupUsers(ids) };
}

// Уборка секретным ключом: файлы → оплаты → заказы (герои, фото, журнал —
// каскадом) → пользователи.
export async function cleanupUsers(userIds: string[]) {
  if (!userIds.length) return;
  for (const id of userIds) {
    const { data: folders } = await admin.storage.from("hero-photos").list(id);
    for (const folder of folders ?? []) {
      const { data: files } = await admin.storage.from("hero-photos").list(`${id}/${folder.name}`);
      const paths = (files ?? []).map((f) => `${id}/${folder.name}/${f.name}`);
      if (paths.length) await admin.storage.from("hero-photos").remove(paths);
    }
  }
  const orders = await admin.from("orders").select("id").in("user_id", userIds);
  if (orders.error) throw orders.error;
  const orderIds = orders.data.map((o) => o.id);
  if (orderIds.length) {
    await admin.from("payments").delete().in("order_id", orderIds);
    const del = await admin.from("orders").delete().in("id", orderIds);
    if (del.error) throw del.error;
  }
  for (const id of userIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) throw error;
  }
}
