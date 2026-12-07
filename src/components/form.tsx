"use client";

import { useFormStatus } from "react-dom";
import { t } from "@/content";


export function SubmitButton({ children, pending: pendingText, className = "" }: { children: React.ReactNode; pending?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`btn btn-primary ${className}`}
    >
      {pending ? (pendingText ?? t.wizard.saving) : children}
    </button>
  );
}

const ERRORS = t.wizard.errors as Record<string, string>;

export function FieldError({ code }: { code?: string }) {
  if (!code) return null;
  return <p role="alert" className="mt-1 text-sm text-red-600">{ERRORS[code] ?? ERRORS.invalid}</p>;
}

function parseNames(json: string): string[] {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

// Общая ошибка формы. Коды — см. FormState.formError.
export function FormError({ code }: { code?: string }) {
  if (!code) return null;
  let text: string;
  if (code === "needHero") text = t.wizard.heroes.needHero;
  else if (code.startsWith("needPhotos:")) text = t.wizard.heroes.needPhotos(parseNames(code.slice("needPhotos:".length)));
  else if (code.startsWith("incomplete:")) {
    const items = code.slice("incomplete:".length).split(",").filter(Boolean).map((m) => t.wizard.review.missing[m] ?? m);
    text = `${t.wizard.review.incomplete} ${items.join(", ")}`;
  } else text = ERRORS[code] ?? ERRORS.save;
  return <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-700 dark:bg-red-950 dark:text-red-300">{text}</p>;
}

// Выбор одного варианта крупными карточками.
export function ChoiceCards({
  name,
  options,
  defaultValue,
}: {
  name: string;
  options: { value: string; label: string; hint?: string }[];
  defaultValue?: string | null;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map((o) => (
        <label
          key={o.value}
          className="flex cursor-pointer items-start gap-3 rounded-2xl border border-zinc-300 bg-surface/60 p-4 transition-colors hover:border-zinc-400 has-[:checked]:border-accent has-[:checked]:bg-accent/10 has-[:checked]:ring-1 has-[:checked]:ring-accent dark:border-zinc-700"
        >
          <input type="radio" name={name} value={o.value} defaultChecked={defaultValue === o.value} className="mt-1" />
          <span>
            <span className="block font-medium">{o.label}</span>
            {o.hint && <span className="block text-sm text-zinc-500">{o.hint}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}
