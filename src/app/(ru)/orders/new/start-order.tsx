"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { t } from "@/content";
import { FormError, SubmitButton } from "@/components/form";
import { startOrder, type FormState } from "@/app/(ru)/orders/actions";
import { goal } from "@/lib/analytics";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      remove: (id: string) => void;
    };
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => reject(new Error("turnstile script")));
  });
}

// Гость без сессии: невидимая проверка Turnstile, затем сразу мастер.
// Виджет показывается, только если Cloudflare попросит что-то нажать.
export function StartOrderAuto({ siteKey }: { siteKey: string }) {
  const [state, action] = useActionState<FormState, FormData>(startOrder, {});
  const form = useRef<HTMLFormElement>(null);
  const token = useRef<HTMLInputElement>(null);
  const widget = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(!siteKey);

  useEffect(() => {
    if (!siteKey) return;
    let id: string | null = null;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !widget.current || !window.turnstile) return;
        id = window.turnstile.render(widget.current, {
          sitekey: siteKey,
          appearance: "interaction-only",
          language: "ru",
          callback: (value: string) => {
            if (token.current) token.current.value = value;
            form.current?.requestSubmit();
          },
          "error-callback": () => setFailed(true),
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey]);

  const error = !siteKey ? "captchaOff" : failed ? "captcha" : state.formError;
  return (
    <form ref={form} action={action} onSubmit={() => goal("order_wizard_start")} className="flex flex-col items-center gap-4 py-10 text-center" data-testid="start-order">
      <input ref={token} type="hidden" name="turnstile" />
      {!error && (
        <p className="flex items-center gap-3 text-lg text-zinc-400" role="status">
          <span aria-hidden className="size-3 animate-pulse rounded-full bg-accent" />
          {t.orders.opening}
        </p>
      )}
      <div ref={widget} />
      <FormError code={error} />
    </form>
  );
}

// Уже есть сессия (вернулся анонимный клиент или админ): кнопка «Начать».
export function StartOrderButton() {
  const [state, action] = useActionState<FormState, FormData>(startOrder, {});
  return (
    <form action={action} onSubmit={() => goal("order_wizard_start")} className="flex flex-col gap-3">
      <div>
        <SubmitButton pending={t.orders.starting}>{t.orders.start}</SubmitButton>
      </div>
      <FormError code={state.formError} />
    </form>
  );
}
