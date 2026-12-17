import { texts } from "@/content";
import type { Lang } from "@/lib/i18n";
import { emailAddress, instagramUrl, phoneHref, siteConfig, telegramUrl } from "@/lib/site-config";

// «Контакты»: каналы связи (незаполненные скрыты) и визитка: .vcf, QR, картинка.
export function ContactsPage({ lang }: { lang: Lang }) {
  const c = texts(lang).contacts;
  const q = lang === "en" ? "?lang=en" : "";
  const email = emailAddress();
  const tg = telegramUrl();
  const ig = instagramUrl();
  const rows = [
    { label: c.site, value: siteConfig.url.replace(/^https?:\/\//, ""), href: siteConfig.url },
    { label: c.phone, value: siteConfig.phone, href: phoneHref(siteConfig.phone) },
    tg && { label: c.telegram, value: `@${siteConfig.telegram.replace(/^@/, "")}`, href: tg },
    email && { label: c.email, value: email, href: `mailto:${email}` },
    ig && { label: c.instagram, value: `@${siteConfig.instagram.replace(/^@/, "")}`, href: ig },
  ].filter((r): r is { label: string; value: string; href: string } => Boolean(r));

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-6 py-12 sm:py-16">
      <header className="flex flex-col gap-3">
        <h1 className="text-4xl sm:text-5xl">{c.title}</h1>
        <p className="text-lg text-zinc-400">{c.lead}</p>
      </header>

      <dl className="card grid divide-y divide-zinc-800 px-6" data-testid="contacts">
        {rows.map((r) => (
          <div key={r.label} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-sm text-zinc-500">{r.label}</dt>
            <dd>
              <a href={r.href} className="text-lg font-medium hover:text-accent" {...(r.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>
                {r.value}
              </a>
            </dd>
          </div>
        ))}
      </dl>

      <section className="flex flex-col gap-6" data-testid="business-card">
        <div className="flex flex-col gap-2">
          <h2 className="text-3xl">{c.cardTitle}</h2>
          <p className="text-zinc-400">{c.cardLead}</p>
        </div>
        <div className="grid items-center gap-8 lg:grid-cols-[1.6fr_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element -- PNG собирает наш роут, оптимизация не нужна */}
          <img src={`/api/vcard/card${q}`} alt={c.cardAlt} width={1050} height={600} loading="lazy" className="w-full rounded-2xl border border-zinc-800" />
          <div className="flex flex-col items-center gap-5 lg:items-start">
            {/* eslint-disable-next-line @next/next/no-img-element -- PNG собирает наш роут */}
            <img src={`/api/vcard/qr${q}`} alt={c.qrAlt} width={200} height={200} loading="lazy" className="size-48 rounded-xl" />
            <div className="flex w-full flex-col gap-3 sm:w-auto">
              <a href={`/api/vcard${q}`} className="btn btn-primary" data-testid="save-contact" data-goal="vcard_download">
                {c.saveContact}
              </a>
              <a href={`/api/vcard/card${q}`} download="kadr-card.png" className="btn btn-secondary" data-testid="download-card" data-goal="vcard_download">
                {c.downloadCard}
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
