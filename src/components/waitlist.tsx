"use client";

import Link from "next/link";
import { useActionState } from "react";
import { t } from "@/content";
import { SubmitButton } from "@/components/form";
import { inputClass } from "@/components/input-class";
import { joinWaitlist, type WaitlistState } from "@/app/waitlist/actions";

// «Скоро откроем заказы» + форма листа ожидания (пока ORDERS_OPEN выключен).
export function Waitlist({ defaultEmail }: { defaultEmail?: string }) {
  const [state, action] = useActionState<WaitlistState, FormData>(joinWaitlist, {});
  return (
    <section className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-zinc-200 p-6 text-left dark:border-zinc-800" data-testid="waitlist">
      <h2 className="text-2xl font-semibold">{t.waitlist.title}</h2>
      <p className="text-zinc-600 dark:text-zinc-400">{t.waitlist.lead}</p>
      {state.done ? (
        <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-green-800 dark:bg-green-950 dark:text-green-200">
          {t.waitlist.done}
        </p>
      ) : (
        <form action={action} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t.waitlist.emailLabel}</span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              defaultValue={defaultEmail}
              placeholder={t.waitlist.emailPlaceholder}
              className={inputClass}
            />
          </label>
          {state.error && (
            <p role="alert" className="text-sm text-red-600">{t.waitlist[state.error]}</p>
          )}
          <SubmitButton pending={t.waitlist.sending}>{t.waitlist.submit}</SubmitButton>
        </form>
      )}
      <p className="text-xs text-zinc-500">
        {t.waitlist.notePrefix}
        <Link href="/privacy" className="underline underline-offset-2">{t.waitlist.privacyLink}</Link>.
      </p>
    </section>
  );
}
