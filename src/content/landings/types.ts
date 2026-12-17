// Контент лендинга сегмента: один шаблон (src/components/landing-page.tsx), свои тексты.
// Факты только реальные: цены — из базы, срок и хранение фото — из настроек.
// Отзывов и логотипов клиентов нет — не добавлять, пока их нет на самом деле.

// Ответ в FAQ: строка или функция от настроек (срок изготовления, дни хранения фото).
export type FaqAnswer = string | ((s: { wait: string; photoDays: number }) => string);

export type LandingContent = {
  metaTitle: string;
  metaDescription: string;
  hero: { eyebrow: string; title: string; lead: string; cta: string };
  pains: { title: string; items: { title: string; text: string }[] };
  how: { title: string; steps: { title: string; text: string }[] };
  example: { title: string; story: string; scenes: { time: string; text: string }[] };
  // Только партнёрам: условия. Значение «[ЗАПОЛНИТЬ…]» на сайте не показывается.
  terms?: { title: string; text: string };
  faq: { q: string; a: FaqAnswer }[];
  final: { title: string; lead: string; cta: string };
};
