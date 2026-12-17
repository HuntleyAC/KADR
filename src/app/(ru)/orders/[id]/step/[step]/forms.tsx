"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { t } from "@/content";
import { ChoiceCards, FieldError, FormError, SubmitButton } from "@/components/form";
import { inputClass } from "@/components/input-class";
import { StepNav } from "@/components/wizard-shell";
import { saveStep, type FormState } from "@/app/(ru)/orders/actions";
import { OCCASIONS, STORY_FIELDS, VOICEOVERS, type Story } from "@/lib/orders/schema";
import { formatKzt, scenesFor } from "@/lib/orders/format";

function useStep(orderId: string, step: number) {
  return useActionState<FormState, FormData>(saveStep.bind(null, orderId, step), {});
}

function Next({ orderId, step, label = t.wizard.next }: { orderId: string; step: number; label?: string }) {
  return (
    <StepNav orderId={orderId} step={step}>
      <SubmitButton>{label}</SubmitButton>
    </StepNav>
  );
}

export function OccasionForm({ orderId, occasion, other }: { orderId: string; occasion: string | null; other: string | null }) {
  const [state, action] = useStep(orderId, 1);
  const [value, setValue] = useState(occasion);
  return (
    <form action={action} className="flex flex-col gap-4" onChange={(e) => {
      const el = e.target;
      if (el instanceof HTMLInputElement && el.name === "occasion") setValue(el.value);
    }}>
      <ChoiceCards name="occasion" defaultValue={occasion} options={OCCASIONS.map((o) => ({ value: o, label: t.orders.occasion[o] }))} />
      <FieldError code={state.errors?.occasion} />
      {value === "other" && (
        <label className="flex flex-col gap-2">
          <span className="font-medium">{t.wizard.occasion.otherLabel}</span>
          <input name="occasion_other" defaultValue={other ?? ""} maxLength={200} className={inputClass} />
          <FieldError code={state.errors?.occasion_other} />
        </label>
      )}
      <FormError code={state.formError} />
      <Next orderId={orderId} step={1} />
    </form>
  );
}

export function StoryForm({ orderId, story }: { orderId: string; story: Story }) {
  const [state, action] = useStep(orderId, 2);
  return (
    <form action={action} className="flex flex-col gap-5">
      {STORY_FIELDS.map((f) => (
        <label key={f} className="flex flex-col gap-2">
          <span className="font-medium">{t.wizard.story.fields[f].label}</span>
          <span className="text-sm text-zinc-500">{t.wizard.story.fields[f].hint}</span>
          <textarea name={f} defaultValue={story[f] ?? ""} rows={f === "free" ? 6 : 3} maxLength={5000} className={inputClass} />
          {f === "free" && <FieldError code={state.errors?.free} />}
        </label>
      ))}
      <FormError code={state.formError} />
      <Next orderId={orderId} step={2} />
    </form>
  );
}

export function StyleForm({ orderId, styleId, styles }: { orderId: string; styleId: string | null; styles: { id: string; name: string; description: string }[] }) {
  const [state, action] = useStep(orderId, 4);
  return (
    <form action={action} className="flex flex-col gap-4">
      <ChoiceCards name="style_id" defaultValue={styleId} options={styles.map((s) => ({ value: s.id, label: s.name, hint: s.description }))} />
      <FieldError code={state.errors?.style_id} />
      <FormError code={state.formError} />
      <Next orderId={orderId} step={4} />
    </form>
  );
}

export function DurationForm({ orderId, duration, prices }: { orderId: string; duration: number | null; prices: { duration_sec: number; price_kzt: number }[] }) {
  const [state, action] = useStep(orderId, 5);
  return (
    <form action={action} className="flex flex-col gap-4">
      <ChoiceCards
        name="duration_sec"
        defaultValue={duration ? String(duration) : null}
        options={prices.map((p) => ({
          value: String(p.duration_sec),
          label: t.wizard.duration.option(p.duration_sec, scenesFor(p.duration_sec)),
          hint: formatKzt(p.price_kzt),
        }))}
      />
      <FieldError code={state.errors?.duration_sec} />
      <FormError code={state.formError} />
      <Next orderId={orderId} step={5} />
    </form>
  );
}

export function VoiceForm({ orderId, voiceover, overlay }: { orderId: string; voiceover: string; overlay: boolean }) {
  const [state, action] = useStep(orderId, 6);
  return (
    <form action={action} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 font-medium">{t.wizard.voice.voiceLabel}</legend>
        <ChoiceCards name="voiceover" defaultValue={voiceover} options={VOICEOVERS.map((v) => ({ value: v, label: t.orders.voiceover[v] }))} />
        <FieldError code={state.errors?.voiceover} />
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 font-medium">{t.wizard.voice.overlayLabel}</legend>
        <ChoiceCards
          name="text_overlay"
          defaultValue={overlay ? "yes" : "no"}
          options={[
            { value: "yes", label: t.wizard.voice.yes },
            { value: "no", label: t.wizard.voice.no },
          ]}
        />
        <FieldError code={state.errors?.text_overlay} />
      </fieldset>
      <FormError code={state.formError} />
      <Next orderId={orderId} step={6} />
    </form>
  );
}

export function ContactsForm({
  orderId,
  loginEmail,
  values,
}: {
  orderId: string;
  // Email входа (админ, клиент по ссылке из письма) — показываем, не спрашиваем.
  loginEmail: string | null;
  values: { name: string | null; phone: string | null; telegram: string | null; email: string | null };
}) {
  const [state, action] = useStep(orderId, 7);
  const c = t.wizard.contacts;
  const typed = state.values ?? {};
  return (
    <form action={action} className="flex flex-col gap-6">
      <label className="flex flex-col gap-2">
        <span className="font-medium">{c.nameLabel}</span>
        <input name="contact_name" defaultValue={typed.contact_name ?? values.name ?? ""} autoComplete="name" maxLength={80} className={inputClass} />
        <FieldError code={state.errors?.contact_name} />
      </label>
      <label className="flex flex-col gap-2">
        <span className="font-medium">{c.phoneLabel}</span>
        <input
          name="contact_phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          defaultValue={typed.contact_phone ?? values.phone ?? ""}
          placeholder={c.phonePlaceholder}
          maxLength={32}
          className={inputClass}
        />
        <FieldError code={state.errors?.contact_phone} />
      </label>
      <label className="flex flex-col gap-2">
        <span className="font-medium">{c.telegramLabel}</span>
        <input
          name="contact_telegram"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          defaultValue={typed.contact_telegram ?? values.telegram ?? ""}
          placeholder={c.telegramPlaceholder}
          maxLength={64}
          className={inputClass}
        />
        <FieldError code={state.errors?.contact_telegram} />
      </label>
      {loginEmail ? (
        <div className="flex flex-col gap-1">
          <span className="font-medium">{c.emailLogin}</span>
          <span className="text-lg">{loginEmail}</span>
        </div>
      ) : (
        <label className="flex flex-col gap-2">
          <span className="font-medium">{c.emailLabel}</span>
          <input name="contact_email" type="email" autoComplete="email" defaultValue={typed.contact_email ?? values.email ?? ""} maxLength={254} className={inputClass} />
          <span className="text-sm text-zinc-500">{c.emailNote}</span>
          <FieldError code={state.errors?.contact_email} />
        </label>
      )}
      <FormError code={state.formError} />
      <Next orderId={orderId} step={7} />
    </form>
  );
}

export function ConsentForm({ orderId, consented, showcase }: { orderId: string; consented: boolean; showcase: boolean }) {
  const [state, action] = useStep(orderId, 8);
  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex items-start gap-3">
        <input type="checkbox" name="consent_data" defaultChecked={consented} className="mt-1 size-5 shrink-0" />
        <span>
          {t.wizard.consent.data}{" "}
          {t.wizard.consent.privacyPrefix}
          <Link href="/privacy" target="_blank" className="underline">{t.wizard.consent.privacyLink}</Link>.
        </span>
      </label>
      <FieldError code={state.errors?.consent_data} />
      <label className="flex items-start gap-3">
        <input type="checkbox" name="consent_showcase" defaultChecked={showcase} className="mt-1 size-5 shrink-0" />
        <span>{t.wizard.consent.showcase}</span>
      </label>
      <FormError code={state.formError} />
      <Next orderId={orderId} step={8} label={t.wizard.toReview} />
    </form>
  );
}
