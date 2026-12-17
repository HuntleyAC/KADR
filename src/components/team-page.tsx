import Image from "next/image";
import { texts } from "@/content";
import type { Lang } from "@/lib/i18n";
import { isFilled } from "@/lib/site-config";
import { advisors, initials, team, type Person } from "@/lib/team";

// «О нас»: команда и (если есть) менторы. Незаполненные поля не показываются.
export function TeamPage({ lang }: { lang: Lang }) {
  const tm = texts(lang).team;
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-6 py-12 sm:py-16">
      <header className="flex flex-col gap-3">
        <h1 className="text-4xl sm:text-5xl">{tm.title}</h1>
        <p className="text-lg text-zinc-400">{tm.lead}</p>
      </header>
      <ul className="grid gap-6 md:grid-cols-2" data-testid="team">
        {team.map((p) => (
          <PersonCard key={p.id} person={p} lang={lang} />
        ))}
      </ul>
      {advisors.length > 0 && (
        <section className="flex flex-col gap-6" data-testid="advisors">
          <h2 className="text-3xl">{tm.advisors}</h2>
          <ul className="grid gap-6 md:grid-cols-2">
            {advisors.map((p) => (
              <PersonCard key={p.id} person={p} lang={lang} />
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function PersonCard({ person: p, lang }: { person: Person; lang: Lang }) {
  const tm = texts(lang).team;
  const name = p.name[lang];
  return (
    <li className="card flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex items-center gap-5">
        {p.photo ? (
          <Image src={p.photo} alt={name} width={96} height={96} className="size-24 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="grid size-24 shrink-0 place-items-center rounded-full border border-accent/40 bg-accent/10 font-display text-3xl text-accent">
            {initials(name)}
          </span>
        )}
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl">{name}</h2>
          <span className="font-medium text-accent">{p.role[lang]}</span>
        </div>
      </div>
      <dl className="flex flex-col gap-4">
        {isFilled(p.area[lang]) && <Field label={tm.area}>{p.area[lang]}</Field>}
        {isFilled(p.achievement[lang]) && <Field label={tm.achievement}>{p.achievement[lang]}</Field>}
      </dl>
      {p.bio && isFilled(p.bio[lang]) && <p className="text-sm text-zinc-400">{p.bio[lang]}</p>}
    </li>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{label}</dt>
      <dd className="leading-7 text-zinc-300">{children}</dd>
    </div>
  );
}
