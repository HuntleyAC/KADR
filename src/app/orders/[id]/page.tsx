import { redirect } from "next/navigation";
import { OrderSummary } from "@/components/order-summary";
import { OrderStatus } from "@/components/order-status";
import { OrderLink } from "@/components/order-link";
import { siteOrigin } from "@/lib/site-origin";
import { getActiveStyles, getHeroesWithPhotos, getMissingFields, getMyOrder, getPublicSettings } from "@/lib/orders/queries";
import { stepForMissing } from "@/lib/orders/steps";

export const instant = false;

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  const { user, order } = await getMyOrder(id); // чужой заказ → 404

  // Черновик — продолжить мастер с первого незаполненного шага.
  if (order.status === "draft") {
    const step = stepForMissing(await getMissingFields(id));
    redirect(step ? `/orders/${id}/step/${step}` : `/orders/${id}/review`);
  }

  const [heroes, styles, settings] = await Promise.all([getHeroesWithPhotos(id), getActiveStyles(), getPublicSettings()]);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <OrderStatus order={order} settings={settings} />
      <OrderLink url={`${await siteOrigin()}/o/${order.access_token}`} />

      <OrderSummary
        order={order}
        heroes={heroes}
        styleName={styles.find((s) => s.id === order.style_id)?.name ?? null}
        email={order.contact_email ?? (user.is_anonymous ? "" : (user.email ?? ""))}
      />
    </main>
  );
}
