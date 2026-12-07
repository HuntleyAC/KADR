"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const EVERY_MS = 5000;

// Пока идут генерации: раз в 5 секунд просим сервер спросить Higgsfield (запасной путь
// к webhook, а локально — единственный) и обновляем карточку.
export function GenerationsPoller({ orderId, text }: { orderId: string; text: string }) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(`/admin/orders/${orderId}/generations`, { method: "POST" });
        const r = (await res.json().catch(() => null)) as { active?: boolean } | null;
        if (stopped) return;
        router.refresh();
        // Всё закончилось — опрос остановится сам после обновления (поллер исчезнет).
        if (r && r.active === false) return;
      } catch {
        /* сеть — попробуем в следующий раз */
      }
      if (!stopped) timer = setTimeout(tick, EVERY_MS);
    };
    timer = setTimeout(tick, 2000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [orderId, router]);
  return (
    <p role="status" className="text-sm text-zinc-500" data-testid="generations-polling">
      {text}
    </p>
  );
}
