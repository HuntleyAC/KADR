import Anthropic from "@anthropic-ai/sdk";
import { getCurrentUser, userIsAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { runChatTurn, type ChatEvent } from "@/lib/claude/engine";

// Ответ Claude с рассуждениями и вызовами инструментов может идти минуты.
export const maxDuration = 300;

const MAX_TEXT = 8000;

// Чат с Claude по заказу. Только админ; ответ — поток строк JSON (по событию
// на строку): текст по мере генерации, «думает», результат инструмента, итог.
export async function POST(request: Request, { params }: RouteContext<"/admin/orders/[id]/chat">) {
  // Та же проверка, что в requireAdmin(), но с ответом 404 (это API, а не страница).
  const user = await getCurrentUser();
  if (!user || !userIsAdmin(user)) return new Response("Not found", { status: 404 });

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.slice(0, MAX_TEXT) : "";

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: ChatEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        await runChatTurn({
          admin: createAdminClient(),
          // Ключ — ANTHROPIC_API_KEY из окружения сервера (в браузер не попадает).
          anthropic: new Anthropic(),
          model: process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5-5",
          orderId: id,
          actorId: user.id,
          text,
          emit,
        });
      } catch (e) {
        console.error("chat failed:", e instanceof Error ? e.message : e);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
