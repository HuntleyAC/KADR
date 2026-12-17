import Link from "next/link";
import { texts } from "@/content";
import type { Lang } from "@/lib/i18n";
import { telegramUrl } from "@/lib/site-config";

// Кнопка «Оформить заказ» → мастер (/orders/new; если заказы закрыты, он сам
// покажет лист ожидания). Мастер только на русском — в EN под кнопкой подсказка.
export function OrderButton({
  lang,
  testId,
  className = "btn btn-primary btn-lg btn-cta",
}: {
  lang: Lang;
  testId?: string;
  className?: string;
}) {
  const s = texts(lang).site;
  const button = (
    <Link href="/orders/new" className={className} data-testid={testId}>
      {s.nav.order}
    </Link>
  );
  if (lang === "ru") return button;
  return (
    <span className="flex flex-col items-center gap-2 sm:items-start">
      {button}
      <OrderNote lang={lang} />
    </span>
  );
}

export function OrderNote({ lang }: { lang: Lang }) {
  const note = texts(lang).site.orderNote;
  const tg = telegramUrl();
  if (!note.text) return null;
  return (
    <span className="text-xs text-zinc-500">
      {note.text}
      {tg ? " " : "."}
      {tg && (
        <a href={tg} className="text-accent underline-offset-4 hover:underline" target="_blank" rel="noopener">
          {note.telegram}
        </a>
      )}
    </span>
  );
}
