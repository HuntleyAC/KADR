import Link from "next/link";
import { redirect } from "next/navigation";
import { t } from "@/content";
import { OrderSummary } from "@/components/order-summary";
import { formatKzt } from "@/lib/orders/format";
import { getActiveStyles, getHeroesWithPhotos, getMissingFields, getMyOrder, getPrices } from "@/lib/orders/queries";
import { SubmitOrder } from "./submit";

export const instant = false;

export default async function ReviewPage({ params }: PageProps<"/orders/[id]/review">) {
  const { id } = await params;
  const { user, order } = await getMyOrder(id); // проверка владельца — до всего остального
  if (order.status !== "draft") redirect(`/orders/${id}`);

  const [heroes, styles, prices, missing] = await Promise.all([
    getHeroesWithPhotos(id),
    getActiveStyles(),
    getPrices(),
    getMissingFields(id),
  ]);
  const price = prices.find((p) => p.duration_sec === order.duration_sec)?.price_kzt;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <div className="flex flex-col gap-2">
        <Link href={`/orders/${id}/step/8`} className="text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400">
          ← {t.wizard.back}
        </Link>
        <h1 className="text-3xl font-semibold">{t.wizard.review.title}</h1>
      </div>
      <OrderSummary
        order={order}
        heroes={heroes}
        styleName={styles.find((s) => s.id === order.style_id)?.name ?? null}
        email={user.email ?? ""}
        editable
      />
      <div className="flex flex-col gap-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        {price !== undefined && (
          <p className="text-2xl font-semibold">
            {t.wizard.review.price}: {formatKzt(price)}
          </p>
        )}
        <SubmitOrder orderId={id} initialError={missing.length ? `incomplete:${missing.join(",")}` : undefined} />
      </div>
    </main>
  );
}
