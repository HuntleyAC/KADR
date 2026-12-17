import { Suspense } from "react";
import { texts } from "@/content";
import type { Lang } from "@/lib/i18n";
import { formatKzt, scenesFor } from "@/lib/orders/format";
import { getPrices } from "@/lib/orders/queries";

const POPULAR_SEC = 60;

// Пакеты «Мини / Фильм / Большой фильм»: цены — из таблицы prices (справочник в админке).
export function Packages({ lang }: { lang: Lang }) {
  return (
    <Suspense fallback={<div className="h-40" />}>
      <PackageList lang={lang} />
    </Suspense>
  );
}

async function PackageList({ lang }: { lang: Lang }) {
  const p = texts(lang).packages;
  const prices = await getPrices();
  return (
    <ul className="grid gap-4 pt-2 sm:grid-cols-3" data-testid="packages">
      {prices.map((row) => {
        const popular = row.duration_sec === POPULAR_SEC;
        return (
          <li key={row.duration_sec} className={`card relative flex flex-col gap-1 p-6 ${popular ? "border-accent! ring-1 ring-accent" : ""}`}>
            {popular && <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-0.5 text-xs font-semibold text-on-accent">{p.popular}</span>}
            {p.names[row.duration_sec] && <span className="font-display text-2xl">{p.names[row.duration_sec]}</span>}
            <span className="font-medium">{p.length(row.duration_sec)}</span>
            <span className="text-sm text-zinc-500">{p.scenes(scenesFor(row.duration_sec))}</span>
            <span className="mt-3 font-display text-4xl font-semibold">{formatKzt(row.price_kzt)}</span>
          </li>
        );
      })}
    </ul>
  );
}
