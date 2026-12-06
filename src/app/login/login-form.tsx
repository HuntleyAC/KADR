"use client";

import { useActionState } from "react";
import { t } from "@/content";
import { sendMagicLink, type LoginState } from "./actions";

const messages: Record<LoginState["status"], string | null> = {
  idle: null,
  sent: t.login.sent,
  invalid: t.login.invalidEmail,
  rate_limited: t.login.rateLimited,
  error: t.login.failed,
};

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendMagicLink, { status: "idle" });
  const message = state.status === "idle" && linkError ? t.login.linkError : messages[state.status];

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-2 text-left">
        <span className="text-sm font-medium">{t.login.emailLabel}</span>
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder={t.login.emailPlaceholder}
          className="rounded-lg border border-zinc-300 px-4 py-3 dark:border-zinc-700 dark:bg-zinc-900"
        />
      </label>
      <button
        type="submit"
        disabled={pending || state.status === "sent"}
        className="rounded-lg bg-foreground px-4 py-3 font-medium text-background disabled:opacity-50"
      >
        {pending ? t.login.sending : t.login.submit}
      </button>
      {message && (
        <p
          role="status"
          className={state.status === "sent" ? "text-green-700 dark:text-green-400" : "text-red-600"}
        >
          {message}
        </p>
      )}
    </form>
  );
}
