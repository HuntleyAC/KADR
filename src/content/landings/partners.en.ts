import type { LandingContent } from "./types";

export const partnersEn: LandingContent = {
  metaTitle: "Partnership for florists, gift shops and event agencies",
  metaDescription:
    "Add a personal animated film based on your client's story to a bouquet, gift or event — and earn a commission.",
  hero: {
    eyebrow: "Florists · Gift shops · Event agencies",
    title: "Add a personal film to a bouquet or event and earn a commission",
    lead: "KADR makes short animated films based on personal stories. Offer them to your clients together with a bouquet, a gift or a celebration.",
    cta: "Discuss a partnership",
  },
  pains: {
    title: "What partners deal with",
    items: [
      { title: "Bouquets and gifts look alike", text: "Clients struggle to see the difference — so they choose on price." },
      { title: "The average order hits a ceiling", text: "Another catalogue item rarely adds anything truly personal." },
      { title: "An event needs a personal moment", text: "Guests remember the story of the people being celebrated, not the décor and the buffet." },
    ],
  },
  how: {
    title: "How the partnership works",
    steps: [
      { title: "Get in touch", text: "We'll agree on the format: how you will offer the film to your clients." },
      { title: "Offer the film to clients", text: "The client tells their story and uploads photos, and we approve the script with them before production." },
      { title: "Earn a commission", text: "On every order from your clients." },
    ],
  },
  example: {
    title: "Sample script",
    story: "Story: a client orders a bouquet for a wedding anniversary and adds a 30-second film about how the couple met at a friends' wedding.",
    scenes: [
      { time: "0–10 s", text: "A friends' wedding: two guests reach for the same glass." },
      { time: "10–20 s", text: "A dance, string lights, their first conversation." },
      { time: "20–30 s", text: "Years later — the same dance at home, caption: “Happy anniversary”." },
    ],
  },
  terms: {
    title: "Terms",
    text: "[ЗАПОЛНИТЬ: partner commission terms in English]",
  },
  faq: [
    { q: "Who is the partnership for?", a: "Florists, gift shops and event agencies — anyone who helps clients with gifts and celebrations." },
    { q: "What is the commission?", a: "[ЗАПОЛНИТЬ: commission size and terms in English]" },
    { q: "How much does a film cost for the client?", a: "See the Prices section above: from 30 seconds to 2 minutes." },
    { q: "How long does it take?", a: ({ wait }) => wait },
    { q: "Who approves the script?", a: "We send the script to the client on Telegram or WhatsApp before generation — changes before production are free." },
  ],
  final: { title: "Let's talk", lead: "Message or call us — we'll explain how to join.", cta: "Discuss a partnership" },
};
