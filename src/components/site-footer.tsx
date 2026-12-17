import Link from "next/link";
import { t, texts } from "@/content";
import { localePath, type Lang } from "@/lib/i18n";
import { emailAddress, instagramUrl, siteConfig, telegramUrl, phoneHref } from "@/lib/site-config";
import { SEGMENTS } from "@/lib/segments";

// Футер публичных страниц: лендинги, разделы, соцсети. Незаполненные соцсети не показываются.
export function SiteFooter({ lang }: { lang: Lang }) {
  const s = texts(lang).site;
  const f = s.footer;
  const socials = [
    { href: telegramUrl(), label: "Telegram", icon: <TelegramIcon /> },
    { href: instagramUrl(), label: "Instagram", icon: <InstagramIcon /> },
  ].filter((x): x is { href: string; label: string; icon: React.ReactElement } => Boolean(x.href));
  const email = emailAddress();

  return (
    <footer className="mt-auto border-t border-zinc-800 bg-surface/40" data-testid="site-footer">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3">
          <Link href={localePath(lang, "/")} className="font-display text-xl font-semibold">
            {t.brand.name}
          </Link>
          <p className="text-zinc-400">{f.tagline}</p>
        </div>

        <FooterList title={f.forWhom}>
          {SEGMENTS.map((seg) => (
            <Link key={seg} href={localePath(lang, `/l/${seg}`)} className="hover:text-accent">
              {f.segments[seg]}
            </Link>
          ))}
        </FooterList>

        <FooterList title={f.project}>
          <Link href={localePath(lang, "/about")} className="hover:text-accent">{s.nav.about}</Link>
          <Link href={localePath(lang, "/team")} className="hover:text-accent">{s.nav.team}</Link>
          <Link href={localePath(lang, "/news")} className="hover:text-accent">{f.blog}</Link>
          <Link href={localePath(lang, "/contacts")} className="hover:text-accent">{s.nav.contacts}</Link>
          <Link href="/privacy" className="hover:text-accent" hrefLang="ru">{f.privacy}</Link>
        </FooterList>

        <FooterList title={s.nav.contacts}>
          <a href={phoneHref(siteConfig.phone)} className="hover:text-accent">{siteConfig.phone}</a>
          {email && <a href={`mailto:${email}`} className="hover:text-accent">{email}</a>}
          {socials.length > 0 && (
            <div className="flex gap-3 pt-1" aria-label={f.socials}>
              {socials.map((x) => (
                <a key={x.label} href={x.href} aria-label={x.label} title={x.label} target="_blank" rel="noopener" className="grid size-9 place-items-center rounded-full border border-zinc-700 hover:border-accent hover:text-accent">
                  {x.icon}
                </a>
              ))}
            </div>
          )}
        </FooterList>
      </div>
    </footer>
  );
}

function FooterList({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{title}</span>
      {children}
    </div>
  );
}

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
      <path d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.6 13.2 1.9 11.7c-1-.3-1-1 .2-1.5L20.6 3c.9-.3 1.6.2 1.3 1.3Z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
