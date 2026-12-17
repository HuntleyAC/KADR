import type { Lang } from "@/lib/i18n";
import { emailAddress, siteConfig } from "@/lib/site-config";
import { team } from "@/lib/team";

// Визитка основателя: vCard 3.0 (.vcf), QR на неё и картинка-визитка.

// Экранирование текста в vCard 3.0: \ , ; и перевод строки.
export function escapeVCard(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\;");
}

export type CardData = {
  firstName: string;
  lastName: string;
  fullName: string;
  title: string;
  org: string;
  phone: string;
  email: string | null;
  url: string;
};

export function cardData(lang: Lang): CardData {
  const ceo = team.find((p) => p.id === "arsenii")!;
  // RU «Чупин Арсений» (фамилия, имя), EN «Arsenii Chupin» (имя, фамилия).
  const parts = ceo.name[lang].split(" ");
  const [lastName, firstName] = lang === "ru" ? [parts[0]!, parts[1]!] : [parts[1]!, parts[0]!];
  return {
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    title: ceo.role[lang],
    org: "KADR",
    phone: siteConfig.phone,
    email: emailAddress(),
    url: siteConfig.url,
  };
}

export function buildVCard(c: CardData): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCard(c.lastName)};${escapeVCard(c.firstName)};;;`,
    `FN:${escapeVCard(c.fullName)}`,
    `ORG:${escapeVCard(c.org)}`,
    `TITLE:${escapeVCard(c.title)}`,
    `TEL;TYPE=CELL,VOICE:${c.phone.replace(/[^+\d]/g, "")}`,
    ...(c.email ? [`EMAIL;TYPE=INTERNET:${c.email}`] : []),
    `URL:${c.url}`,
    "END:VCARD",
  ];
  // По стандарту строки разделяются CRLF.
  return lines.join("\r\n") + "\r\n";
}

export function vcardUrl(lang: Lang): string {
  return `${siteConfig.url}/api/vcard${lang === "en" ? "?lang=en" : ""}`;
}

export function langParam(url: string): Lang {
  return new URL(url).searchParams.get("lang") === "en" ? "en" : "ru";
}
