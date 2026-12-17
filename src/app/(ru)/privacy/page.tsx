import type { Metadata } from "next";
import { t } from "@/content";

// « — KADR» добавляет шаблон заголовка корневого layout.
export const metadata: Metadata = { title: t.privacy.title };

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{t.privacy.title}</h1>
        <p className="text-sm text-zinc-500">{t.privacy.updated}</p>
      </header>
      {t.privacy.sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{s.title}</h2>
          {s.paragraphs.map((p) => (
            <p key={p} className="leading-7">{p}</p>
          ))}
        </section>
      ))}
    </main>
  );
}
