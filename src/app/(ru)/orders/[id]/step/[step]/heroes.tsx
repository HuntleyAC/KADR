"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/content";
import { FieldError, FormError, SubmitButton } from "@/components/form";
import { inputClass } from "@/components/input-class";
import { StepNav } from "@/components/wizard-shell";
import { addHero, deleteHero, deletePhoto, preparePhotoUpload, saveStep, updateHero, type FormState } from "@/app/(ru)/orders/actions";
import { HERO_ROLES, PHOTO_MAX_BYTES, PHOTO_TYPES, PHOTOS_MAX } from "@/lib/orders/schema";
import type { HeroWithPhotos } from "@/lib/orders/queries";
import { createClient } from "@/lib/supabase/client";

export function HeroesStep({ orderId, heroes }: { orderId: string; heroes: HeroWithPhotos[] }) {
  const [state, next] = useActionState<FormState, FormData>(saveStep.bind(null, orderId, 3), {});
  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-lg bg-zinc-100 px-4 py-3 text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">{t.wizard.heroes.tips}</p>
      {heroes.map((h) => (
        <HeroCard key={h.id} orderId={orderId} hero={h} />
      ))}
      <HeroFields orderId={orderId} />
      <form action={next} className="flex flex-col gap-4">
        <FormError code={state.formError} />
        <StepNav orderId={orderId} step={3}>
          <SubmitButton>{t.wizard.next}</SubmitButton>
        </StepNav>
      </form>
    </div>
  );
}

// Форма нового героя или редактирования существующего.
function HeroFields({ orderId, hero, onDone }: { orderId: string; hero?: HeroWithPhotos; onDone?: () => void }) {
  const action = hero ? updateHero.bind(null, orderId, hero.id) : addHero.bind(null, orderId);
  // Ключ сбрасывает форму после успешного добавления.
  const [formKey, setFormKey] = useState(0);
  const [state, formAction] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    if (!result.errors && !result.formError) {
      if (hero) onDone?.();
      else setFormKey((k) => k + 1);
    }
    return result;
  }, {});

  return (
    <form
      key={formKey}
      action={formAction}
      className={`grid gap-3 sm:grid-cols-[1fr_6rem_1fr] ${hero ? "" : "rounded-xl border border-dashed border-zinc-300 p-4 dark:border-zinc-700"}`}
    >
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{t.wizard.heroes.name}</span>
        <input name="name" defaultValue={hero?.name} maxLength={80} className={inputClass} />
        <FieldError code={state.errors?.name} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{t.wizard.heroes.age}</span>
        <input name="age" type="number" min={0} max={150} inputMode="numeric" defaultValue={hero?.age ?? ""} className={inputClass} />
        <FieldError code={state.errors?.age} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{t.wizard.heroes.role}</span>
        <select name="role" defaultValue={hero?.role ?? ""} className={inputClass}>
          <option value="" disabled>—</option>
          {HERO_ROLES.map((r) => (
            <option key={r} value={r}>{t.orders.role[r]}</option>
          ))}
        </select>
        <FieldError code={state.errors?.role} />
      </label>
      <div className="flex gap-3 sm:col-span-3">
        <SubmitButton pending={hero ? t.wizard.saving : t.wizard.heroes.adding}>{hero ? t.wizard.heroes.save : t.wizard.heroes.add}</SubmitButton>
        {hero && (
          <button type="button" onClick={onDone} className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
            {t.wizard.heroes.cancel}
          </button>
        )}
      </div>
      <div className="sm:col-span-3">
        <FormError code={state.formError} />
      </div>
    </form>
  );
}

function HeroCard({ orderId, hero }: { orderId: string; hero: HeroWithPhotos }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [, startTransition] = useTransition();

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const problems: string[] = [];
    const room = PHOTOS_MAX - hero.photos.length;
    const list = Array.from(files);
    if (list.length > room) problems.push(t.wizard.heroes.photoLimit);

    setUploading(true);
    const supabase = createClient();
    for (const file of list.slice(0, Math.max(room, 0))) {
      if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
        problems.push(t.wizard.heroes.photoWrongType(file.name));
        continue;
      }
      if (file.size > PHOTO_MAX_BYTES) {
        problems.push(t.wizard.heroes.photoTooBig(file.name));
        continue;
      }
      // Одноразовую ссылку на загрузку выдаёт сервер (лимиты с IP, проверка заказа).
      const ticket = await preparePhotoUpload(orderId, hero.id, { type: file.type, size: file.size });
      if ("error" in ticket) {
        if (ticket.error === "rate") problems.push(t.wizard.heroes.photoRate);
        else if (ticket.error === "limit") problems.push(t.wizard.heroes.photoLimit);
        else if (ticket.error === "size") problems.push(t.wizard.heroes.photoTooBig(file.name));
        else if (ticket.error === "type") problems.push(t.wizard.heroes.photoWrongType(file.name));
        else problems.push(t.wizard.heroes.photoFailed(file.name));
        if (ticket.error === "rate" || ticket.error === "limit" || ticket.error === "locked") break;
        continue;
      }
      const { path, token } = ticket;
      const up = await supabase.storage.from("hero-photos").uploadToSignedUrl(path, token, file, { contentType: file.type });
      if (up.error) {
        problems.push(t.wizard.heroes.photoFailed(file.name));
        continue;
      }
      const row = await supabase.from("hero_photos").insert({ hero_id: hero.id, order_id: orderId, storage_path: path });
      if (row.error) {
        await supabase.storage.from("hero-photos").remove([path]);
        problems.push(row.error.message.includes("hero_photo_limit") ? t.wizard.heroes.photoLimit : t.wizard.heroes.photoFailed(file.name));
      }
    }
    setErrors(problems);
    setUploading(false);
    startTransition(() => router.refresh());
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-300 p-4 dark:border-zinc-700" data-testid="hero-card">
      {editing ? (
        <HeroFields orderId={orderId} hero={hero} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {hero.name}
            <span className="ml-2 font-normal text-zinc-500">
              {t.orders.role[hero.role as keyof typeof t.orders.role]}
              {hero.age !== null ? `, ${hero.age}` : ""}
            </span>
          </h2>
          <div className="flex gap-4 text-sm">
            <button type="button" onClick={() => setEditing(true)} className="underline-offset-4 hover:underline">
              {t.wizard.heroes.edit}
            </button>
            <form
              action={deleteHero.bind(null, orderId, hero.id)}
              onSubmit={(e) => {
                if (!confirm(t.wizard.heroes.removeConfirm)) e.preventDefault();
              }}
            >
              <button type="submit" className="text-red-600 underline-offset-4 hover:underline">
                {t.wizard.heroes.remove}
              </button>
            </form>
          </div>
        </div>
      )}

      <p className={`text-sm ${hero.photos.length === 0 ? "text-amber-700 dark:text-amber-400" : "text-zinc-500"}`} data-testid="photo-count">
        {t.wizard.heroes.photos(hero.photos.length)}
      </p>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {hero.photos.map((p) => (
          <li key={p.id} className="relative aspect-square overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
            {p.url && (
              // Подписанная ссылка на приватный файл — next/image тут не нужен.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.url} alt={hero.name} className="size-full object-cover" />
            )}
            <form action={deletePhoto.bind(null, orderId, p.id)} className="absolute right-1 top-1">
              <button type="submit" aria-label={t.wizard.heroes.removePhoto} className="rounded-full bg-black/60 px-2 text-white">
                ×
              </button>
            </form>
          </li>
        ))}
      </ul>

      {hero.photos.length < PHOTOS_MAX && (
        <label className="flex w-fit cursor-pointer flex-col gap-1">
          <span className="btn btn-secondary">
            {uploading ? t.wizard.heroes.uploading : t.wizard.heroes.addPhotos}
          </span>
          <input
            type="file"
            multiple
            // Без HEIC: iPhone тогда сам отдаст JPEG.
            accept={PHOTO_TYPES.join(",")}
            disabled={uploading}
            className="sr-only"
            data-testid="photo-input"
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = "";
            }}
          />
          <span className="text-xs text-zinc-500">{t.wizard.heroes.photoTypes}</span>
        </label>
      )}
      {errors.map((err) => (
        <p key={err} role="alert" className="text-sm text-red-600">{err}</p>
      ))}
    </section>
  );
}
