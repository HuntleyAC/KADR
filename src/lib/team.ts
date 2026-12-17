import type { Lang } from "@/lib/i18n";

// Команда и менторы — на двух языках. Поле со значением «[ЗАПОЛНИТЬ…]» на сайте не показывается.
// Фото: положить файл в public/team/ и указать путь, например "/team/arsenii.jpg".
// Пока photo = null — круг с инициалами.

type Localized = Record<Lang, string>;

export type Person = {
  id: string;
  name: Localized;
  role: Localized;
  area: Localized;
  achievement: Localized;
  bio?: Localized;
  photo: string | null;
};

export const team: Person[] = [
  {
    id: "arsenii",
    name: { ru: "Чупин Арсений", en: "Arsenii Chupin" },
    role: { ru: "CEO & Founder", en: "CEO & Founder" },
    area: { ru: "Продукт, разработка, AI-продакшн", en: "Product, engineering, AI production" },
    achievement: {
      ru: "AI-креатор: делает анимационные фильмы по личным историям. В одиночку собрал платформу KADR.",
      en: "AI creator who makes animated films based on personal stories. Built the KADR platform single-handedly.",
    },
    bio: {
      ru: "Студент 4 курса KBTU (IT Management), участник KBTU Esports.",
      en: "4th-year student at KBTU (IT Management), member of KBTU Esports.",
    },
    photo: null, // [ЗАПОЛНИТЬ: положить public/team/arsenii.jpg и вписать "/team/arsenii.jpg"]
  },
  {
    id: "ebenezer",
    name: { ru: "Ebenezer", en: "Ebenezer" },
    role: { ru: "Co-Founder", en: "Co-Founder" },
    area: { ru: "Маркетинг, продажи, партнёрства", en: "Marketing, sales, partnerships" },
    achievement: {
      ru: "[ЗАПОЛНИТЬ: достижение Ebenezer]",
      en: "[ЗАПОЛНИТЬ: Ebenezer's achievement in English]",
    },
    photo: null, // [ЗАПОЛНИТЬ: положить public/team/ebenezer.jpg и вписать "/team/ebenezer.jpg"]
  },
];

// Менторы / Advisory Board. Пока пусто — блок на странице скрыт.
// [ЗАПОЛНИТЬ: менторы — в том же формате, что команда]
export const advisors: Person[] = [];

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
