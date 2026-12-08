import Link from "next/link";
import { t } from "@/content";
import { STORY_FIELDS, type Story } from "@/lib/orders/schema";
import type { HeroWithPhotos } from "@/lib/orders/queries";
import { contactLine } from "@/lib/orders/contacts";
import type { Database } from "@/lib/supabase/database.types";

type Order = Database["public"]["Tables"]["orders"]["Row"];

// Сводка заказа: на итоге мастера (со ссылками «Изменить») и на странице заказа.
export function OrderSummary({
  order,
  heroes,
  styleName,
  email,
  editable = false,
}: {
  order: Order;
  heroes: HeroWithPhotos[];
  styleName: string | null;
  email: string;
  editable?: boolean;
}) {
  const story = (order.story ?? {}) as Story;
  const edit = (step: number) =>
    editable ? (
      <Link href={`/orders/${order.id}/step/${step}`} className="text-sm font-normal underline-offset-4 hover:underline">
        {t.wizard.review.edit}
      </Link>
    ) : null;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="flex items-baseline justify-between text-xl font-semibold">{t.order.story}{edit(2)}</h2>
        <p className="text-zinc-500">
          {order.occasion ? t.orders.occasion[order.occasion] : "—"}
          {order.occasion === "other" && order.occasion_other ? `: ${order.occasion_other}` : ""}{" "}
          {edit(1)}
        </p>
        {STORY_FIELDS.filter((f) => story[f]).map((f) => (
          <div key={f}>
            <p className="text-sm font-medium text-zinc-500">{t.wizard.story.fields[f].label}</p>
            <p className="whitespace-pre-line">{story[f]}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="flex items-baseline justify-between text-xl font-semibold">{t.order.heroes}{edit(3)}</h2>
        {heroes.map((h) => (
          <div key={h.id} className="flex flex-col gap-2">
            <p className="font-medium">
              {h.name}{" "}
              <span className="font-normal text-zinc-500">
                {t.orders.role[h.role as keyof typeof t.orders.role]}
                {h.age !== null ? `, ${h.age}` : ""}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              {h.photos.map((p) =>
                p.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.id} src={p.url} alt={h.name} className="size-20 rounded-lg object-cover" />
                ) : null,
              )}
            </div>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t.order.details}</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt className="text-zinc-500">{t.order.style}</dt>
          <dd>{styleName ?? "—"} {edit(4)}</dd>
          <dt className="text-zinc-500">{t.order.duration}</dt>
          <dd>{order.duration_sec ? t.home.seconds(order.duration_sec) : "—"} {edit(5)}</dd>
          <dt className="text-zinc-500">{t.order.voice}</dt>
          <dd>
            {t.orders.voiceover[order.voiceover]} · {order.text_overlay ? t.wizard.review.overlayYes : t.wizard.review.overlayNo} {edit(6)}
          </dd>
          <dt className="text-zinc-500">{t.order.contacts}</dt>
          <dd data-testid="summary-contacts">
            {[contactLine(order), email].filter(Boolean).join(" · ") || "—"} {edit(7)}
          </dd>
        </dl>
        <p className="text-sm text-zinc-500">
          {order.consent_showcase ? t.wizard.review.showcaseYes : t.wizard.review.showcaseNo} {edit(8)}
        </p>
      </section>
    </div>
  );
}
