import { Suspense } from "react";
import { texts } from "@/content";
import { landing } from "@/content/landings";
import type { FaqAnswer } from "@/content/landings/types";
import { localePath, type Lang } from "@/lib/i18n";
import type { Segment } from "@/lib/segments";
import { isFilled } from "@/lib/site-config";
import { INTERNAL_SOURCE } from "@/lib/utm";
import { getPublicSettings } from "@/lib/orders/queries";
import { Packages } from "@/components/packages";
import { OrderButton } from "@/components/order-button";
import { CtaLink } from "@/components/cta-link";
import { Faq } from "@/components/faq";
import { FilmDivider } from "@/components/reveal";
import { GoalOnView } from "@/components/yandex-metrika";

// Один шаблон для всех лендингов сегментов: хиро → боли → как работает → пример → цены → FAQ → CTA.
export function LandingPage({ segment, lang }: { segment: Segment; lang: Lang }) {
  const c = landing(segment, lang);
  const l = texts(lang).landing;
  const cta = (label: string, testId: string) =>
    segment === "partners" ? (
      // Партнёрам — не мастер, а контакты; метки сохраняются (или ставятся внутренние).
      <CtaLink
        href={localePath(lang, "/contacts")}
        className="btn btn-primary btn-lg btn-cta"
        testId={testId}
        fallbackUtm={{ utm_source: INTERNAL_SOURCE, utm_medium: "landing", utm_campaign: "partners" }}
      >
        {label}
      </CtaLink>
    ) : (
      <OrderButton lang={lang} label={label} testId={testId} />
    );

  return (
    <main className="flex w-full flex-1 flex-col overflow-x-clip" data-segment={segment}>
      <GoalOnView name={`landing_view_${segment}`} />
      <section className="hero-glow mx-auto flex w-full max-w-4xl flex-col items-center gap-6 px-6 py-14 text-center sm:py-24">
        <span className="text-sm font-semibold uppercase tracking-wider text-accent">{c.hero.eyebrow}</span>
        <h1 className="text-[2.1rem] leading-[1.1] sm:text-5xl lg:text-6xl" data-testid="landing-title">
          {c.hero.title}
        </h1>
        <p className="max-w-2xl text-lg leading-8 text-zinc-400">{c.hero.lead}</p>
        {cta(c.hero.cta, "landing-cta")}
      </section>

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-6 pb-16 sm:gap-24 sm:pb-24">
        <section className="flex flex-col gap-6">
          <h2 className="text-3xl sm:text-4xl">{c.pains.title}</h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {c.pains.items.map((p) => (
              <li key={p.title} className="card flex flex-col gap-2 p-6">
                <span className="text-lg font-semibold">{p.title}</span>
                <span className="text-zinc-400">{p.text}</span>
              </li>
            ))}
          </ul>
        </section>

        <FilmDivider />

        <section className="flex flex-col gap-6">
          <h2 className="text-3xl sm:text-4xl">{c.how.title}</h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {c.how.steps.map((s, i) => (
              <li key={s.title} className="card flex flex-col gap-3 p-6">
                <span className="font-display text-4xl text-accent" aria-hidden>
                  {i + 1}
                </span>
                <span className="text-lg font-semibold">{s.title}</span>
                <span className="text-zinc-400">{s.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-6" data-testid="landing-example">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-3xl sm:text-4xl">{c.example.title}</h2>
            <span className="rounded-full border border-accent/50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-accent">{l.demoBadge}</span>
          </div>
          <div className="card flex flex-col gap-5 p-6 sm:p-8">
            <p className="italic text-zinc-400">{c.example.story}</p>
            <ol className="flex flex-col gap-3">
              {c.example.scenes.map((s) => (
                <li key={s.time} className="grid gap-1 border-l-2 border-accent/50 pl-4 sm:grid-cols-[6rem_1fr] sm:gap-4">
                  <span className="font-mono text-sm text-accent">{s.time}</span>
                  <span className="text-zinc-300">{s.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <FilmDivider />

        <section className="flex flex-col gap-6">
          <h2 className="text-3xl sm:text-4xl">{l.pricesTitle}</h2>
          <Packages lang={lang} />
          {c.terms && isFilled(c.terms.text) && (
            <div className="card flex flex-col gap-2 p-6" data-testid="partner-terms">
              <span className="text-lg font-semibold">{c.terms.title}</span>
              <span className="text-zinc-400">{c.terms.text}</span>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-6">
          <h2 className="text-3xl sm:text-4xl">{l.faqTitle}</h2>
          <div className="flex flex-col gap-3">
            {c.faq
              .filter((f) => typeof f.a === "function" || isFilled(f.a))
              .map((f) => (
                <Faq key={f.q} q={f.q}>
                  <Suspense fallback="…">
                    <Answer a={f.a} lang={lang} />
                  </Suspense>
                </Faq>
              ))}
          </div>
        </section>

        <section className="hero-glow flex flex-col items-center gap-6 py-6 text-center">
          <h2 className="text-4xl sm:text-5xl">{c.final.title}</h2>
          <p className="max-w-lg text-zinc-400">{c.final.lead}</p>
          {cta(c.final.cta, "landing-final-cta")}
        </section>
      </div>
    </main>
  );
}

// Ответ, зависящий от настроек (срок, хранение фото), читается из базы.
async function Answer({ a, lang }: { a: FaqAnswer; lang: Lang }) {
  if (typeof a === "string") return <>{a}</>;
  const { turnaround, photoRetentionDays } = await getPublicSettings();
  return <>{a({ wait: texts(lang).home.faq.wait.a(turnaround), photoDays: photoRetentionDays })}</>;
}
