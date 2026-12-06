import Link from "next/link";
import { Suspense } from "react";
import { t } from "@/content";
import { formatKzt, scenesFor } from "@/lib/orders/format";
import { getPrices } from "@/lib/orders/queries";
import { ordersOpen } from "@/lib/orders/orders-open";
import { Waitlist } from "@/components/waitlist";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-16 px-6 py-16">
      <section className="flex flex-col items-center gap-6 text-center">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">{t.brand.tagline}</h1>
        <p className="max-w-2xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">{t.home.lead}</p>
        {/* Пока заказы закрыты (ORDERS_OPEN), вместо кнопки — лист ожидания.
            Админ начинает заказ по адресу /orders/new. */}
        {ordersOpen() ? (
          <Link href="/orders/new" className="rounded-full bg-foreground px-8 py-4 text-lg font-medium text-background">
            {t.home.cta}
          </Link>
        ) : (
          <Waitlist />
        )}
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-2xl font-semibold">{t.home.howTitle}</h2>
        <ol className="grid gap-6 sm:grid-cols-3">
          {t.home.how.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-2">
              <span className="text-3xl font-semibold text-zinc-400">{i + 1}</span>
              <span className="font-medium">{s.title}</span>
              <span className="text-zinc-600 dark:text-zinc-400">{s.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-2xl font-semibold">{t.home.pricesTitle}</h2>
        <Suspense fallback={<div className="h-28" />}>
          <Prices />
        </Suspense>
      </section>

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
        <li key={p.duration_sec} className="flex flex-col gap-1 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
          <span className="text-lg font-medium">{t.home.seconds(p.duration_sec)}</span>
          <span className="text-sm text-zinc-500">{t.home.priceScenes(scenesFor(p.duration_sec))}</span>
          <span className="mt-2 text-2xl font-semibold">{formatKzt(p.price_kzt)}</span>
        </li>
      ))}
    </ul>
  );
}
