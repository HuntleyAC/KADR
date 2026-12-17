import { PlusIcon } from "@/components/landing/icons";
// Вопрос-ответ: раскрывается без JS (details/summary).
export function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="card group px-5 py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
        {q}
        <PlusIcon className="size-5 shrink-0 text-accent transition-transform group-open:rotate-45" />
      </summary>
      <p className="pt-3 leading-7 text-zinc-400">{children}</p>
    </details>
  );
}
