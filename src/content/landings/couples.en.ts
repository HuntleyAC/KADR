import type { LandingContent } from "./types";

export const couplesEn: LandingContent = {
  metaTitle: "A film about your love story — a gift for couples",
  metaDescription:
    "A short animated film starring the two of you. A gift for an anniversary, Valentine's Day or a proposal.",
  hero: {
    eyebrow: "Anniversary · Valentine's Day · Proposal",
    title: "Your love story — in a short film where you are the main characters",
    lead: "Tell us how you met and what you've been through together. We'll turn it into an animated film starring the two of you.",
    cta: "Create our film",
  },
  pains: {
    title: "Sound familiar?",
    items: [
      { title: "Gifts start repeating", text: "Flowers, jewellery, dinner — it's all been done, and you want a real surprise." },
      { title: "What matters gets lost in the gallery", text: "Thousands of photos on your phone, yet none of them tells your whole story." },
      { title: "Studio animation is slow and expensive", text: "A custom cartoon from a studio takes weeks of work and a budget far beyond one gift." },
    ],
  },
  how: {
    title: "How it works",
    steps: [
      { title: "Tell your story", text: "Answer questions about how you met and your key moments, and upload photos — about 15–20 minutes." },
      { title: "Approve the script", text: "An AI scriptwriter writes the scenes, and before generation we send you the script on Telegram or WhatsApp — changes before production are free." },
      { title: "Give the film", text: "The finished film arrives via a personal link to your order: watch it together again and again." },
    ],
  },
  example: {
    title: "Sample script",
    story: "Story: they met in a coffee queue, their first date was a walk by the sea, and three years later he proposed in the same spot.",
    scenes: [
      { time: "0–10 s", text: "Morning, a coffee shop. She drops her cup, he catches it mid-air — both laugh." },
      { time: "10–20 s", text: "The same table a week later: two cups of coffee and their first long talk." },
      { time: "20–30 s", text: "A sunset walk by the sea — the first date." },
      { time: "30–40 s", text: "A collage of moments together: trips, the kitchen, inside jokes." },
      { time: "40–50 s", text: "The sea again. He goes down on one knee." },
      { time: "50–60 s", text: "A hug, and the caption: “And it all started with one cup of coffee”." },
    ],
  },
  faq: [
    { q: "How long does it take?", a: ({ wait }) => wait },
    { q: "How many photos do you need?", a: "At least one photo of each character; 2–5 clear photos where the face is well visible work best." },
    { q: "Can we change the script?", a: "Yes. Before generation we send you the script on Telegram or WhatsApp — changes before production are free." },
    { q: "Do I need to sign up?", a: "No. You only leave your contact details and get a personal link to your order status." },
    {
      q: "What happens to our photos?",
      a: ({ photoDays }) => `Photos are used only for your film. We delete them ${photoDays} days after delivering the film, or immediately if the order is cancelled.`,
    },
  ],
  final: { title: "Tell us your story", lead: "A few questions and some photos — we'll do the rest.", cta: "Create our film" },
};
