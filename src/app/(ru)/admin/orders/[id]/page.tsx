import Link from "next/link";
import { notFound } from "next/navigation";
import { t } from "@/content";
import { requireAdmin } from "@/lib/auth/session";
import { getOrderForAdmin } from "@/lib/admin/queries";
import { formatKzt, orderNumber } from "@/lib/orders/format";
import { OrderSummary } from "@/components/order-summary";
import { AdminForm } from "@/components/admin-form";
import { inputClass } from "@/components/input-class";
import { advanceOrder, cancelOrder, confirmPayment, refreshPrompt, retryDeletePhotos } from "@/app/(ru)/admin/actions";
import { CHAT_STATUSES } from "@/lib/claude/engine";
import { sceneCount } from "@/lib/claude/request";
import { Chat } from "./chat";
import { CostSummary, ScenesEditor } from "./work";
import { Generations } from "./generations";
import { higgsfieldConfigured } from "@/lib/higgsfield/client";

export const instant = false;

const NEXT_STEP = { paid: "scripting", scripting: "in_production" } as const;

export default async function AdminOrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getOrderForAdmin(id);
  if (!data) notFound();
  const { order, heroes, styleName, events, payments, clientEmail, messages, scenes, spend, usdKztRate, prompt, generations } = data;
  const inWork = (CHAT_STATUSES as readonly string[]).includes(order.status);
  // Чат и сцены — после оплаты; у доставленного или отменённого остаются для просмотра.
  const showWork = inWork || messages.length > 0 || scenes.length > 0 || generations.length > 0;
  // Оценка предложенных, но ещё не запущенных генераций — чтобы заранее показать нехватку лимита.
  const proposedUsd = generations.filter((g) => g.status === "proposed").reduce((s, g) => s + Number(g.estimate_usd), 0);
  const number = orderNumber(order.number);
  const next = NEXT_STEP[order.status as keyof typeof NEXT_STEP];
  const photoCount = heroes.reduce((n, h) => n + h.photos.length, 0);
  const canCancel = order.status !== "delivered" && order.status !== "cancelled";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <Link href="/admin" className="text-sm text-zinc-500 underline-offset-4 hover:underline">{t.admin.order.back}</Link>

      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{t.order.title(number)}</h1>
        <p>
          <span className="text-zinc-500">{t.order.status}: </span>
          <span className="font-medium" data-testid="admin-order-status">{t.orders.status[order.status]}</span>
          {order.price_kzt !== null && <span className="ml-4 font-medium">{formatKzt(order.price_kzt)}</span>}
        </p>
        <p className="text-sm text-zinc-500">
          {t.admin.order.created} {new Date(order.created_at).toLocaleString("ru-RU")}
        </p>
      </header>

      {order.status === "draft" && <p className="rounded-lg bg-zinc-100 px-4 py-3 text-sm dark:bg-zinc-900">{t.admin.order.draftNote}</p>}

      {order.status === "awaiting_payment" && (
        <section className="flex flex-col gap-3 rounded-xl border border-zinc-300 p-5 dark:border-zinc-700">
          <h2 className="text-xl font-semibold">{t.admin.order.payTitle}</h2>
          <p className="text-sm text-zinc-500">{t.admin.order.payLead(number)}</p>
          <AdminForm
            action={confirmPayment.bind(null, order.id)}
            labels={{ amount_kzt: t.admin.order.amount }}
            submit={t.admin.order.paySubmit}
            testId="pay-form"
          >
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t.admin.order.amount}</span>
              <input name="amount_kzt" type="number" min={1} step={1} required defaultValue={order.price_kzt ?? ""} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t.admin.order.comment}</span>
              <input name="comment" maxLength={500} placeholder={t.admin.order.payComment} className={inputClass} />
            </label>
          </AdminForm>
        </section>
      )}

      {next && (
        <section className="flex flex-col gap-3 rounded-xl border border-zinc-300 p-5 dark:border-zinc-700">
          <AdminForm action={advanceOrder.bind(null, order.id, order.status)} submit={t.admin.order.advance(t.orders.status[next])} testId="advance-form">
            <p className="text-sm text-zinc-500">{t.admin.order.advanceLead}</p>
          </AdminForm>
        </section>
      )}
      {order.status === "cancelled" && (
        <section className="flex flex-col gap-3 rounded-lg bg-zinc-100 px-4 py-3 text-sm dark:bg-zinc-900" data-testid="photos-state">
          {photoCount === 0 ? (
            <p>{t.admin.order.photosDeleted}</p>
          ) : (
            <AdminForm action={retryDeletePhotos.bind(null, order.id)} submit={t.admin.order.deletePhotos} danger>
              <p>{t.admin.order.photosLeft(photoCount)}</p>
            </AdminForm>
          )}
        </section>
      )}
      {order.status === "in_production" && <p className="text-sm text-zinc-500">{t.admin.order.deliveredLater}</p>}

      {showWork && (
        <>
          <CostSummary orderId={order.id} spend={spend} rate={usdKztRate} proposedUsd={inWork ? proposedUsd : 0} />
          <section className="flex flex-col gap-2 rounded-xl border border-zinc-300 p-5 text-sm dark:border-zinc-700" data-testid="prompt-snapshot">
            <h2 className="text-xl font-semibold">{t.admin.prompt.title}</h2>
            {prompt.snapshotAt ? (
              <>
                <p>{t.admin.prompt.since(new Date(prompt.snapshotAt).toLocaleString("ru-RU"))}</p>
                <p className={prompt.differs ? "text-amber-700 dark:text-amber-400" : "text-zinc-500"}>
                  {prompt.differs ? t.admin.prompt.differs : t.admin.prompt.same}
                </p>
                {prompt.differs && inWork && (
                  <AdminForm action={refreshPrompt.bind(null, order.id)} submit={t.admin.prompt.refresh} confirmText={t.admin.prompt.refreshConfirm} testId="refresh-prompt" />
                )}
              </>
            ) : (
              <p className="text-zinc-500">{t.admin.prompt.none}</p>
            )}
          </section>
          <Chat orderId={order.id} messages={messages} enabled={inWork} />
          <ScenesEditor
            orderId={order.id}
            count={sceneCount(order.duration_sec)}
            scenes={scenes}
            heroes={heroes.map((h) => ({ id: h.id, name: h.name }))}
            editable={inWork}
          />
          <Generations orderId={order.id} items={generations} editable={inWork} configured={higgsfieldConfigured()} />
        </>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t.admin.order.payments}</h2>
        {payments.length === 0 ? (
          <p className="text-zinc-500">{t.admin.order.noPayments}</p>
        ) : (
          <ul className="flex flex-col gap-1" data-testid="payments">
            {payments.map((p) => (
              <li key={p.id}>
                {formatKzt(p.amount_kzt)} · {new Date(p.created_at).toLocaleString("ru-RU")}
                {p.comment && <span className="text-zinc-500"> · {p.comment}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <OrderSummary order={order} heroes={heroes} styleName={styleName} email={clientEmail} />

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t.admin.order.events}</h2>
        <ol className="flex flex-col gap-1 text-sm" data-testid="events">
          {events.map((e) => (
            <li key={e.id}>
              <span className="text-zinc-500">{new Date(e.created_at).toLocaleString("ru-RU")}</span>{" "}
              {/* Статус не менялся (например, «Продолжить сверх лимита») — только комментарий. */}
              {e.from_status !== e.to_status && (
                <>
                  {e.from_status ? `${t.orders.status[e.from_status]} → ` : ""}
                  {t.orders.status[e.to_status]}
                </>
              )}
              <span className="text-zinc-500"> · {e.byAdmin ? t.admin.order.byAdmin : t.admin.order.byClient}</span>
              {e.comment && <span> · {e.comment}</span>}
            </li>
          ))}
        </ol>
      </section>

      {canCancel && (
        <section className="flex flex-col gap-3 rounded-xl border border-red-200 p-5 dark:border-red-900">
          <h2 className="text-xl font-semibold">{t.admin.order.cancelTitle}</h2>
          <AdminForm
            action={cancelOrder.bind(null, order.id)}
            labels={{ reason: t.admin.order.cancelReason }}
            submit={t.admin.order.cancelSubmit}
            confirmText={t.admin.order.cancelConfirm}
            danger
            testId="cancel-form"
          >
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t.admin.order.cancelReason}</span>
              <input name="reason" maxLength={500} className={inputClass} />
            </label>
          </AdminForm>
        </section>
      )}
    </main>
  );
}
