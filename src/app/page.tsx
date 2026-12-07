import Link from "next/link";
import { Suspense } from "react";
import { t } from "@/content";
import { formatKzt, scenesFor } from "@/lib/orders/format";
import { getPrices, getPublicSettings } from "@/lib/orders/queries";
import { ordersOpen } from "@/lib/orders/orders-open";
import { Waitlist } from "@/components/waitlist";
import { FilmDivider, Reveal } from "@/components/reveal";
import { HeroReel } from "@/components/landing/reel";
import {
  CalendarHeartIcon,
  ClapperIcon,
  GiftIcon,
  HeartIcon,
  HomeIcon,
  PenPhotoIcon,
  PlayIcon,
  PlusIcon,
  RingsIcon,
  SparkleIcon,
} from "@/components/landing/icons";

const h = t.home;
const OCCASION_ICONS = [GiftIcon, CalendarHeartIcon, HeartIcon, RingsIcon, HomeIcon, SparkleIcon];
const STEP_ICONS = [PenPhotoIcon, ClapperIcon, PlayIcon];
// Отметка «Популярный» — у ролика на минуту.
const POPULAR_SEC = 60;

export default function Home() {
  // Пока заказы закрыты (ORDERS_OPEN), основная кнопка ведёт к листу ожидания внизу страницы.
  // Админ начинает заказ по адресу /orders/new.
  const open = ordersOpen();
  const primary = open ? (
    <Link href="/orders/new" className="btn btn-primary btn-lg">
      {h.cta}
    </Link>
  ) : (
    <a href="#waitlist" className="btn btn-primary btn-lg">
      {h.hero.waitlist}
    </a>
  );

  return (
    <main className="flex w-full flex-1 flex-col overflow-x-clip">
      {/* Первый экран: на телефоне помещается целиком (высота экрана минус шапка). */}
      <section className="hero-glow mx-auto grid min-h-[calc(100svh-61px)] w-full max-w-6xl content-center items-center gap-5 px-6 py-5 sm:gap-10 sm:py-16 lg:min-h-0 lg:grid-cols-[1.05fr_1fr] lg:py-24">
        <div className="flex flex-col items-start gap-4 sm:gap-6">
          <h1 className="text-[2.1rem] leading-[1.08] sm:text-6xl lg:text-[4rem]">{h.hero.title}</h1>
          <p className="max-w-xl text-base leading-7 text-zinc-400 sm:text-lg sm:leading-8">
            {h.hero.lead}{" "}
            <Suspense fallback={null}>
              <FromPrice />
            </Suspense>
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            {primary}
            <a href="#how" className="btn btn-secondary btn-lg">
              {h.hero.how}
            </a>
          </div>
        </div>
        <HeroReel />
      </section>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 pb-16 sm:gap-24 sm:pb-24">
        <Reveal as="section" className="flex flex-col gap-6">
          <h2 className="text-3xl sm:text-4xl">{h.occasionsTitle}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {h.occasions.map((label, i) => {
              const Icon = OCCASION_ICONS[i];
              return (
                <li key={label} className="card flex items-center gap-3 px-4 py-3.5 transition-colors hover:border-accent">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/12 text-accent">
                    <Icon className="size-5" />
                  </span>
                  <span className="font-medium">{label}</span>
                </li>
              );
            })}
          </ul>
        </Reveal>

        <FilmDivider />

        <Reveal as="section" id="how" className="flex scroll-mt-6 flex-col gap-6">
          <h2 className="text-3xl sm:text-4xl">{h.howTitle}</h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {h.how.map((s, i) => {
              const Icon = STEP_ICONS[i];
              return (
                <li key={s.title} className="card flex flex-col gap-3 p-6">
                  <span className="flex items-center justify-between">
                    <span className="grid size-11 place-items-center rounded-xl border border-accent/40 text-accent">
                      <Icon />
                    </span>
                    <span className="font-display text-4xl text-zinc-700" aria-hidden>
                      {i + 1}
                    </span>
                  </span>
                  <span className="text-lg font-semibold leading-snug">{s.title}</span>
                  <span className="text-zinc-400">{s.text}</span>
                </li>
              );
            })}
          </ol>
        </Reveal>

        <Reveal as="section" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-3xl sm:text-4xl">{h.exampleTitle}</h2>
            <p className="text-zinc-400">{h.exampleLead}</p>
          </div>
          {/* Место под демо-фильм и историю, по которой он снят. */}
          <div className="card grid overflow-hidden lg:grid-cols-[1.4fr_1fr]" data-testid="example">
            <div className="film-frame grid aspect-video place-items-center">
              <span className="flex flex-col items-center gap-3 text-zinc-400">
                <PlayIcon className="size-12 text-accent" />
                {h.exampleSoon}
              </span>
            </div>
            <div className="flex flex-col justify-center gap-3 p-6" aria-hidden>
              <span className="h-3 w-2/3 rounded-full bg-surface-2" />
              <span className="h-3 w-full rounded-full bg-surface-2" />
              <span className="h-3 w-5/6 rounded-full bg-surface-2" />
            </div>
          </div>
        </Reveal>

        <FilmDivider />

        <Reveal as="section" className="flex flex-col gap-6">
          <h2 className="text-3xl sm:text-4xl">{h.pricesTitle}</h2>
          <Suspense fallback={<div className="h-40" />}>
            <Prices />
          </Suspense>
        </Reveal>

        <Reveal as="section" className="flex flex-col gap-6">
          <h2 className="text-3xl sm:text-4xl">{h.faqTitle}</h2>
          <div className="flex flex-col gap-3" data-testid="faq">
            <Faq q={h.faq.wait.q}>
              <Suspense fallback="…">
                <Turnaround />
              </Suspense>
            </Faq>
            <Faq q={h.faq.dislike.q}>{h.faq.dislike.a}</Faq>
            <Faq q={h.faq.photos.q}>
              <Suspense fallback="…">
                <PhotosAnswer />
              </Suspense>{" "}
              {h.faq.photos.more}{" "}
              <Link href="/privacy" className="text-accent underline-offset-4 hover:underline">
                {h.faq.photos.link}
              </Link>
              .
            </Faq>
            <Faq q={h.faq.noPhotos.q}>{h.faq.noPhotos.a}</Faq>
          </div>
        </Reveal>

        <section id="waitlist" className="hero-glow flex scroll-mt-6 flex-col items-center gap-6 py-6 text-center">
          <h2 className="text-4xl sm:text-5xl">{h.finalTitle}</h2>
          <p className="max-w-lg text-zinc-400">{open ? h.finalLeadOpen : h.finalLead}</p>
          {open ? primary : <Waitlist />}
        </section>

        <footer className="border-t border-zinc-200 pt-6 text-sm text-zinc-500 dark:border-zinc-800">
          <Link href="/privacy" className="underline-offset-4 hover:underline">
            {h.privacyLink}
          </Link>
        </footer>
      </div>
    </main>
  );
}

// Вопрос-ответ: раскрывается без JS (details/summary).
function Faq({ q, children }: { q: string; children: React.ReactNode }) {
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

async function FromPrice() {
  const prices = await getPrices();
  if (!prices.length) return null;
  const min = Math.min(...prices.map((p) => p.price_kzt));
  return <span className="whitespace-nowrap font-semibold text-foreground">{h.hero.from(formatKzt(min))}</span>;
}

async function Turnaround() {
  const { turnaround } = await getPublicSettings();
  return <>{h.faq.wait.a(turnaround)}</>;
}

async function PhotosAnswer() {
  const { photoRetentionDays } = await getPublicSettings();
  return <>{h.faq.photos.a(photoRetentionDays)}</>;
}

async function Prices() {
  const prices = await getPrices();
  return (
    <ul className="grid gap-4 pt-2 sm:grid-cols-3">
      {prices.map((p) => {
        const popular = p.duration_sec === POPULAR_SEC;
        return (
          <li key={p.duration_sec} className={`card relative flex flex-col gap-1 p-6 ${popular ? "border-accent! ring-1 ring-accent" : ""}`}>
            {popular && (
              <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-0.5 text-xs font-semibold text-on-accent">{h.popular}</span>
            )}
            <span className="text-lg font-medium">{h.duration(p.duration_sec)}</span>
            <span className="text-sm text-zinc-500">{h.priceScenes(scenesFor(p.duration_sec))}</span>
            <span className="mt-3 font-display text-4xl font-semibold">{formatKzt(p.price_kzt)}</span>
          </li>
        );
      })}
    </ul>
  );
}
