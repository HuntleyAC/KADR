import { getCurrentUser, userIsAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { toCsv } from "@/lib/admin/csv";

// Выгрузка листа ожидания. Проверка админа — та же, что в requireAdmin(),
// но с ответом 404 вместо перехода (это файл, а не страница).
export async function GET() {
  const user = await getCurrentUser();
  if (!userIsAdmin(user)) return new Response("Not found", { status: 404 });

  const { data, error } = await createAdminClient()
    .from("waitlist")
    .select("email, created_at")
    .order("created_at", { ascending: true });
  if (error) {
    console.error("waitlist csv failed:", error.message);
    return new Response("Error", { status: 500 });
  }

  const date = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(["email", "created_at"], data.map((r) => [r.email, r.created_at])), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="kadr-waitlist-${date}.csv"`,
      "cache-control": "no-store",
    },
  });
}
