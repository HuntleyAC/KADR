import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { t } from "@/content";
import { OrderStatus } from "@/components/order-status";
import { getOrderByToken } from "@/lib/orders/shared";
import { getPublicSettings } from "@/lib/orders/queries";

export const instant = false;

// Личные ссылки не индексируем.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SharedOrderPage({ params }: PageProps<"/o/[token]">) {
  const { token } = await params;
  const order = await getOrderByToken(token);
  if (!order) notFound();
  const settings = await getPublicSettings();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <OrderStatus order={order} settings={settings} />
      <p className="text-sm text-zinc-500" data-testid="shared-note">{t.order.sharedNote}</p>
    </main>
  );
}
