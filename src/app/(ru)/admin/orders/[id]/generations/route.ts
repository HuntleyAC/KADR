import { getCurrentUser, userIsAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { pollOrder } from "@/lib/higgsfield/generations";
import { webhookBase } from "@/lib/higgsfield/webhook-base";

export const maxDuration = 300;

// Опрос генераций заказа из карточки: забрать готовые файлы, отправить очередь.
// Запасной путь к webhook. Только админ; остальным — 404.
export async function POST(request: Request, { params }: RouteContext<"/admin/orders/[id]/generations">) {
  const user = await getCurrentUser();
  if (!user || !userIsAdmin(user)) return new Response("Not found", { status: 404 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  try {
    const r = await pollOrder(createAdminClient(), id, webhookBase(request.headers));
    return Response.json(r, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("generations poll failed:", e instanceof Error ? e.message : e);
    return Response.json({ active: true, error: true }, { status: 500 });
  }
}
