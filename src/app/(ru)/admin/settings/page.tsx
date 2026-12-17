import { VIDEO_MODEL_IDS, VIDEO_MODELS } from "@/lib/higgsfield/models";
import { t } from "@/content";
import { requireAdmin } from "@/lib/auth/session";
import { getAdminSettings } from "@/lib/admin/queries";
import { AdminForm } from "@/components/admin-form";
import { inputClass } from "@/components/input-class";
import { saveKaspi, saveParams, savePrices, saveStyle, saveSystemPrompt } from "@/app/(ru)/admin/actions";

export const instant = false;

const s = t.admin.settings;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

function Section({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <h2 className="text-xl font-semibold">{title}</h2>
      {lead && <p className="text-sm text-zinc-500">{lead}</p>}
      {children}
    </section>
  );
}

type Style = Awaited<ReturnType<typeof getAdminSettings>>["styles"][number];

function StyleFields({ style }: { style?: Style }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
        <Field label={s.styleName}>
          <input name="name" defaultValue={style?.name} maxLength={80} className={inputClass} />
        </Field>
        <Field label={s.styleSort}>
          <input name="sort" type="number" min={0} defaultValue={style?.sort ?? 0} className={inputClass} />
        </Field>
      </div>
      <Field label={s.styleDescription}>
        <input name="description" defaultValue={style?.description} maxLength={300} className={inputClass} />
      </Field>
      <Field label={s.stylePrompt}>
        <textarea name="prompt_template" defaultValue={style?.prompt_template} rows={4} className={`${inputClass} font-mono text-sm`} />
      </Field>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="is_active" defaultChecked={style?.is_active ?? true} />
        <span>{s.styleActive}</span>
      </label>
    </>
  );
}

const styleLabels = { name: s.styleName, description: s.styleDescription, prompt_template: s.stylePrompt, sort: s.styleSort };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const { settings, styles, prices } = await getAdminSettings();
  const price = (sec: number) => prices.find((p) => p.duration_sec === sec)?.price_kzt ?? "";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <h1 className="text-3xl font-semibold">{s.title}</h1>

      <Section title={s.kaspi} lead={s.kaspiLead}>
        <AdminForm action={saveKaspi} labels={{ recipient: s.recipient, phone: s.phone, note: s.note }} testId="kaspi-form">
          <Field label={s.recipient}>
            <input name="recipient" defaultValue={settings.kaspi.recipient} maxLength={120} className={inputClass} />
          </Field>
          <Field label={s.phone}>
            <input name="phone" defaultValue={settings.kaspi.phone} maxLength={40} className={inputClass} />
          </Field>
          <Field label={s.note}>
            <input name="note" defaultValue={settings.kaspi.note} maxLength={300} className={inputClass} />
          </Field>
        </AdminForm>
      </Section>

      <Section title={s.prices} lead={s.pricesLead}>
        <AdminForm
          action={savePrices}
          labels={{ price_30: s.price(30), price_60: s.price(60), price_120: s.price(120) }}
          className="flex flex-col gap-3"
          testId="prices-form"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {[30, 60, 120].map((sec) => (
              <Field key={sec} label={s.price(sec)}>
                <input name={`price_${sec}`} type="number" min={0} step={1} defaultValue={price(sec)} className={inputClass} />
              </Field>
            ))}
          </div>
        </AdminForm>
      </Section>

      <Section title={s.params}>
        <AdminForm
          action={saveParams}
          labels={{
            usd_kzt_rate: s.usdRate,
            default_keyframe_variants: s.keyframeVariants,
            default_video_takes: s.videoTakes,
            higgsfield_video_model: s.videoModel,
            order_spend_limit_usd_30: s.spendLimit(30),
            order_spend_limit_usd_60: s.spendLimit(60),
            order_spend_limit_usd_120: s.spendLimit(120),
            turnaround_text: s.turnaround,
            photo_retention_days: s.retention,
          }}
          testId="params-form"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={s.usdRate}>
              <input name="usd_kzt_rate" type="number" min={0} step="0.01" defaultValue={settings.usd_kzt_rate ?? ""} className={inputClass} />
            </Field>
            {([30, 60, 120] as const).map((sec) => (
              <Field key={sec} label={s.spendLimit(sec)}>
                <input
                  name={`order_spend_limit_usd_${sec}`}
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={settings[`order_spend_limit_usd_${sec}`]}
                  className={inputClass}
                />
              </Field>
            ))}
            <Field label={s.keyframeVariants}>
              <input name="default_keyframe_variants" type="number" min={1} max={10} defaultValue={settings.default_keyframe_variants} className={inputClass} />
            </Field>
            <Field label={s.videoTakes}>
              <input name="default_video_takes" type="number" min={1} max={10} defaultValue={settings.default_video_takes} className={inputClass} />
            </Field>
            <Field label={s.videoModel}>
              <select name="higgsfield_video_model" defaultValue={settings.higgsfield_video_model} className={inputClass} data-testid="video-model">
                {VIDEO_MODEL_IDS.map((id) => (
                  <option key={id} value={id}>
                    {VIDEO_MODELS[id].label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={s.turnaround}>
              <input name="turnaround_text" defaultValue={settings.turnaround_text} maxLength={100} className={inputClass} />
            </Field>
            <Field label={s.retention}>
              <input name="photo_retention_days" type="number" min={1} max={365} defaultValue={settings.photo_retention_days} className={inputClass} />
            </Field>
          </div>
        </AdminForm>
      </Section>

      <Section title={s.styles} lead={s.stylesLead}>
        {styles.map((style) => (
          <div key={style.id} className="border-t border-zinc-200 pt-4 first:border-0 first:pt-0 dark:border-zinc-800">
            <AdminForm action={saveStyle.bind(null, style.id)} labels={styleLabels} testId="style-form">
              <StyleFields style={style} />
            </AdminForm>
          </div>
        ))}
        <details className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <summary className="cursor-pointer font-medium">{s.styleNew}</summary>
          <div className="pt-3">
            <AdminForm action={saveStyle.bind(null, null)} labels={styleLabels} submit={s.styleAdd}>
              <StyleFields />
            </AdminForm>
          </div>
        </details>
      </Section>

      <Section title={s.systemPrompt} lead={s.systemPromptLead}>
        <AdminForm action={saveSystemPrompt} labels={{ claude_system_prompt: s.systemPrompt }} testId="prompt-form">
          <textarea
            name="claude_system_prompt"
            aria-label={s.systemPrompt}
            defaultValue={settings.claude_system_prompt}
            rows={14}
            className={`${inputClass} font-mono text-sm`}
          />
        </AdminForm>
      </Section>
    </main>
  );
}
