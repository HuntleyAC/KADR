import type { LandingContent } from "./types";

export const birthdayEn: LandingContent = {
  metaTitle: "A birthday gift — a personal animated film",
  metaDescription:
    "A short animated film about the person you're celebrating: their story, their friends, their jokes. A gift people watch again and again.",
  hero: {
    eyebrow: "Birthday · For someone close",
    title: "A gift people rewatch for years, not forget in a month",
    lead: "Tell us about the person you're celebrating — and we'll make a short animated film starring them.",
    cta: "Create a gift film",
  },
  pains: {
    title: "Sound familiar?",
    items: [
      { title: "A gift just to tick the box", text: "A gift card or another item is convenient, but forgotten within a month." },
      { title: "You want to show you remember", text: "Shared stories and jokes are the most personal thing, yet hard to fit into a gift." },
      { title: "No time for a complex surprise", text: "A home-made video greeting means hours of editing you don't have." },
    ],
  },
  how: {
    title: "How it works",
    steps: [
      { title: "Tell us about them", text: "Answer questions about the person and your shared stories, and upload photos — about 15–20 minutes." },
      { title: "Approve the script", text: "An AI scriptwriter writes the scenes, and before generation we send you the script on Telegram or WhatsApp — changes before production are free." },
      { title: "Celebrate with a film", text: "The finished film arrives via a personal link to your order: send it to the birthday person or play it at the party." },
    ],
  },
  example: {
    title: "Sample script",
    story: "Story: a childhood friend always dreamed of travelling; together they went hiking in the mountains, camped in a tent and laughed at her famous compass joke.",
    scenes: [
      { time: "0–10 s", text: "A girl draws routes of future trips on a world map." },
      { time: "10–20 s", text: "Two friends with backpacks at the foot of the mountains." },
      { time: "20–30 s", text: "Night by the tent: the compass points the wrong way, and both burst out laughing." },
    ],
  },
  faq: [
    { q: "Will it be ready for the birthday?", a: ({ wait }) => `${wait} Plan for this time before the celebration.` },
    { q: "What if the story has several characters?", a: "You can add several characters — each needs at least one photo; 2–5 is better." },
    { q: "How do I give the film?", a: "The finished film is available via a personal link to your order — send it to the birthday person or play it at the party." },
    { q: "Do I need to sign up?", a: "No. You only leave your contact details and get a personal link to your order status." },
    { q: "How do I pay?", a: "By Kaspi transfer: after you place the order we show the amount and payment details." },
  ],
  final: { title: "Give a story, not a thing", lead: "A few questions and some photos — we'll do the rest.", cta: "Create a gift film" },
};
