import { ru, type Texts } from "./ru";
import { en } from "./en";
import type { Lang } from "@/lib/i18n";

// Интерфейс мастера, заказов и админки — только на русском (t).
export const t = ru;

// Строковые литералы из `as const` → string: у английского словаря та же форма,
// но свои тексты. Пропущенный ключ в en.ts — ошибка типов.
export type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : T extends readonly (infer U)[]
      ? readonly Widen<U>[]
      : T extends object
        ? { readonly [K in keyof T]: Widen<T[K]> }
        : T;

// Тексты публичных страниц, у которых есть английская версия.
export type PublicTexts = Widen<Pick<Texts, "brand" | "meta" | "home" | "site" | "packages" | "about" | "team" | "contacts" | "landing" | "news">>;

export function texts(lang: Lang): PublicTexts {
  return lang === "en" ? en : ru;
}
