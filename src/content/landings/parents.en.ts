import type { LandingContent } from "./types";

export const parentsEn: LandingContent = {
  metaTitle: "A film about your parents' life — an anniversary gift",
  metaDescription:
    "A short animated film about your parents' story: from the day they met to their grandchildren. A gift for a milestone birthday or wedding anniversary.",
  hero: {
    eyebrow: "Milestone birthday · Wedding anniversary · Family celebration",
    title: "Give your parents a film about their life: from the day they met to their grandchildren",
    lead: "Gather your family story — how mum and dad met, what your family was like — and we'll turn it into an animated film starring them.",
    cta: "Create a film for my parents",
  },
  pains: {
    title: "Why it's hard to choose a gift for parents",
    items: [
      { title: "“We don't need anything”", text: "Parents often say so — they really don't need things, but they do value attention and memories." },
      { title: "Family stories get forgotten", text: "Stories about how they met and their youth are told at celebrations but never kept anywhere." },
      { title: "Old photos sit in albums", text: "They rarely come out, and they can't show the whole family story." },
    ],
  },
  how: {
    title: "How it works",
    steps: [
      { title: "Tell your family story", text: "Answer questions about how your parents met and key moments, and upload photos — about 15–20 minutes." },
      { title: "Approve the script", text: "An AI scriptwriter writes the scenes, and before generation we send you the script on Telegram or WhatsApp — changes before production are free." },
      { title: "Show it at the celebration", text: "The finished film arrives via a personal link to your order: play it for the whole family." },
    ],
  },
  example: {
    title: "Sample script",
    story: "Story: the parents met during a student internship, married a year later, raised two children and now have three grandchildren.",
    scenes: [
      { time: "0–10 s", text: "A student internship: two young people end up in the same group by chance." },
      { time: "10–20 s", text: "A modest wedding, family all around, the first family photo." },
      { time: "20–30 s", text: "A small flat, the first child's first steps." },
      { time: "30–40 s", text: "Summer trips with the whole family, the children growing up." },
      { time: "40–50 s", text: "A big table, now with grandchildren around it." },
      { time: "50–60 s", text: "The parents hold hands, caption: “Thank you — all of this is because of you”." },
    ],
  },
  faq: [
    { q: "How long does it take?", a: ({ wait }) => wait },
    { q: "Can I use old photos?", a: "Yes, as long as the face is clearly visible. Each character needs at least one photo; 2–5 is better." },
    { q: "Can you add a voiceover?", a: "Yes: a voiceover in Russian or Kazakh, or none. On-screen text can be added too." },
    { q: "Can I change the script?", a: "Yes. Before generation we send you the script on Telegram or WhatsApp — changes before production are free." },
    {
      q: "What happens to family photos?",
      a: ({ photoDays }) => `Photos are used only for the film. We delete them ${photoDays} days after delivering the film, or immediately if the order is cancelled.`,
    },
  ],
  final: { title: "Gather your family story", lead: "A few questions and some photos — we'll do the rest.", cta: "Create a film for my parents" },
};
