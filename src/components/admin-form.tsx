"use client";

import { useActionState } from "react";
import { t } from "@/content";
import { SubmitButton } from "@/components/form";
import type { AdminFormState } from "@/app/admin/actions";

// Форма админки: отправка в server action, «Сохранено» или понятная ошибка.
// labels — подписи полей, чтобы назвать, какие поля заполнены неверно.
export function AdminForm({
  action,
  labels = {},
  submit = t.admin.save,
  confirmText,
  danger = false,
  className = "flex flex-col gap-3",
  children,
  testId,
}: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  labels?: Record<string, string>;
  submit?: string;
  confirmText?: string;
  danger?: boolean;
  className?: string;
  children?: React.ReactNode;
  testId?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const bad = Object.keys(state.errors ?? {});
  return (
    <form
      action={formAction}
      className={className}
      data-testid={testId}
      onSubmit={(e) => {
        if (confirmText && !confirm(confirmText)) e.preventDefault();
      }}
    >
      {children}
      {bad.length > 0 && (
        <p role="alert" className="text-sm text-red-600">
          {t.admin.errors.fields} {bad.map((k) => labels[k] ?? k).join(", ")}
        </p>
      )}
      {state.formError && (
        <p role="alert" className="text-sm text-red-600">{t.admin.errors[state.formError] ?? t.admin.errors.save}</p>
      )}
      <div className="flex items-center gap-3">
        <SubmitButton pending={t.admin.saving} className={danger ? "bg-red-600! text-white!" : ""}>{submit}</SubmitButton>
        {state.saved && !bad.length && !state.formError && (
          <span role="status" className="text-sm text-green-700 dark:text-green-400">{t.admin.saved}</span>
        )}
      </div>
    </form>
  );
}
