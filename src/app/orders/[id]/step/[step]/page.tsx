import { notFound, redirect } from "next/navigation";
import { t } from "@/content";
import { WizardShell } from "@/components/wizard-shell";
import { getActiveStyles, getHeroesWithPhotos, getMyOrder, getPrices } from "@/lib/orders/queries";
import { parseStep } from "@/lib/orders/steps";
import type { Story } from "@/lib/orders/schema";
import { ConsentForm, ContactsForm, DurationForm, OccasionForm, StoryForm, StyleForm, VoiceForm } from "./forms";
import { HeroesStep } from "./heroes";

// Страница зависит от сессии и данных заказа.
export const instant = false;

export default async function StepPage({ params }: PageProps<"/orders/[id]/step/[step]">) {
  const { id, step: rawStep } = await params;
  const step = parseStep(rawStep);
  if (!step) notFound();

  const { user, order } = await getMyOrder(id);
  // Оформленный заказ больше не редактируется.
  if (order.status !== "draft") redirect(`/orders/${id}`);

  const w = t.wizard;
  switch (step) {
    case 1:
      return (
        <WizardShell orderId={id} step={1} title={w.occasion.title}>
          <OccasionForm orderId={id} occasion={order.occasion} other={order.occasion_other} />
        </WizardShell>
      );
    case 2:
      return (
        <WizardShell orderId={id} step={2} title={w.story.title} lead={w.story.lead}>
          <StoryForm orderId={id} story={(order.story ?? {}) as Story} />
        </WizardShell>
      );
    case 3:
      return (
        <WizardShell orderId={id} step={3} title={w.heroes.title} lead={w.heroes.lead}>
          <HeroesStep orderId={id} userId={user.id} heroes={await getHeroesWithPhotos(id)} />
        </WizardShell>
      );
    case 4:
      return (
        <WizardShell orderId={id} step={4} title={w.style.title}>
          <StyleForm orderId={id} styleId={order.style_id} styles={await getActiveStyles()} />
        </WizardShell>
      );
    case 5:
      return (
        <WizardShell orderId={id} step={5} title={w.duration.title}>
          <DurationForm orderId={id} duration={order.duration_sec} prices={await getPrices()} />
        </WizardShell>
      );
    case 6:
      return (
        <WizardShell orderId={id} step={6} title={w.voice.title}>
          <VoiceForm orderId={id} voiceover={order.voiceover} overlay={order.text_overlay} />
        </WizardShell>
      );
    case 7:
      return (
        <WizardShell orderId={id} step={7} title={w.contacts.title}>
          <ContactsForm orderId={id} email={user.email ?? ""} messenger={order.contact_messenger} handle={order.contact_handle} />
        </WizardShell>
      );
    default:
      return (
        <WizardShell orderId={id} step={8} title={w.consent.title}>
          <ConsentForm orderId={id} consented={Boolean(order.consent_data_at)} showcase={order.consent_showcase} />
        </WizardShell>
      );
  }
}
