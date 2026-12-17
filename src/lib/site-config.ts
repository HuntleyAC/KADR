// Контакты и соцсети — одно место для всего сайта (шапка, футер, контакты, визитка).
// Значение, начинающееся с «[ЗАПОЛНИТЬ», считается пустым: на сайте его не видно,
// иконки и строки с ним не показываются.

export const PLACEHOLDER = "[ЗАПОЛНИТЬ]";

export function isFilled(value: string | null | undefined): value is string {
  return Boolean(value && value.trim() && !value.trim().startsWith("[ЗАПОЛНИТЬ"));
}

export const siteConfig = {
  // Адрес сайта для canonical, sitemap, RSS и визитки. Когда появится домен —
  // задать NEXT_PUBLIC_SITE_URL в Vercel.
  url: (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://kadr-beta.vercel.app").replace(/\/$/, ""),
  phone: "+7 777 200 05 02",
  // Ник без @, например kadr_films
  telegram: "[ЗАПОЛНИТЬ: Telegram-ник без @]",
  email: "[ЗАПОЛНИТЬ: email для связи]",
  // Ник без @, например kadr.films
  instagram: "[ЗАПОЛНИТЬ: Instagram-ник без @]",
};

export function phoneHref(phone: string): string {
  return `tel:${phone.replace(/[^+\d]/g, "")}`;
}

export function telegramUrl(): string | null {
  return isFilled(siteConfig.telegram) ? `https://t.me/${siteConfig.telegram.replace(/^@/, "")}` : null;
}

export function instagramUrl(): string | null {
  return isFilled(siteConfig.instagram) ? `https://instagram.com/${siteConfig.instagram.replace(/^@/, "")}` : null;
}

export function emailAddress(): string | null {
  return isFilled(siteConfig.email) ? siteConfig.email : null;
}
