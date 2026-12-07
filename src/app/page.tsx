import Link from "next/link";
import { Suspense } from "react";
import { t } from "@/content";
import { formatKzt, scenesFor } from "@/lib/orders/format";
import { getPrices } from "@/lib/orders/queries";
import { ordersOpen } from "@/lib/orders/orders-open";
import { Waitlist } from "@/components/waitlist";
import { FilmDivider, Reveal } from "@/components/reveal";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-14 overflow-x-clip px-6 py-14 sm:gap-16 sm:py-20">
      <section className="hero-glow flex flex-col items-center gap-6 py-4 text-center sm:py-10">
        <h1 className="text-[2.6rem] leading-[1.1] sm:text-7xl">{t.brand.tagline}</h1>
        <p className="max-w-2xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">{t.home.lead}</p>
        {/* Пока заказы закрыты (ORDERS_OPEN), вместо кнопки — лист ожидания.
            Админ начинает заказ по адресу /orders/new. */}
        {ordersOpen() ? (
          <Link href="/orders/new" className="btn btn-primary btn-lg">
            {t.home.cta}
          </Link>
        ) : (
          <Waitlist />
        )}
      </section>

      <FilmDivider />

      <Reveal as="section" className="flex flex-col gap-6">
        <h2 className="text-3xl">{t.home.howTitle}</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {t.home.how.map((s, i) => (
            <li key={s.title} className="card flex flex-col gap-2 p-5">
              <span className="font-display text-4xl text-accent">{i + 1}</span>
              <span className="font-medium">{s.title}</span>
              <span className="text-zinc-600 dark:text-zinc-400">{s.text}</span>
            </li>
          ))}
        </ol>
      </Reveal>

      <FilmDivider />

      <Reveal as="section" className="flex flex-col gap-6">
        <h2 className="text-3xl">{t.home.pricesTitle}</h2>
        <Suspense fallback={<div className="h-28" />}>
          <Prices />
        </Suspense>
      </Reveal>

      <footer className="border-t border-zinc-200 pt-6 text-sm text-zinc-500 dark:border-zinc-800">
        <Link href="/privacy" className="underline-offset-4 hover:underline">{t.home.privacyLink}</Link>
      </footer>
    </main>
  );
}

async function Prices() {
  const prices = await getPrices();
  return (
    <ul className="grid gap-4 sm:grid-cols-3">
      {prices.map((p) => (
        <li key={p.duration_sec} className="card flex flex-col gap-1 p-5">
          <span className="text-lg font-medium">{t.home.seconds(p.duration_sec)}</span>
          <span className="text-sm text-zinc-500">{t.home.priceScenes(scenesFor(p.duration_sec))}</span>
          <span className="mt-2 font-display text-3xl font-semibold">{formatKzt(p.price_kzt)}</span>
        </li>
      ))}
    </ul>
  );
}
