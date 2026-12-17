import type { PublicTexts } from "./index";

// English texts for public pages (/en/...). Same shape as the matching sections of ru.ts.
// The order wizard, orders, login and admin are Russian-only.
export const en: PublicTexts = {
  brand: {
    name: "KADR",
    tagline: "A short film based on your story",
  },
  meta: {
    title: "KADR — an AI film based on your story",
    description: "Tell us your story, upload photos — and we'll make a short animated film starring you.",
  },
  site: {
    nav: {
      about: "About",
      team: "Team",
      news: "News",
      contacts: "Contacts",
      order: "Order a film",
      menu: "Menu",
      switchLang: "Switch to Russian",
      switchLangShort: "RU",
    },
    orderNote: {
      text: "Order form is in Russian",
      telegram: "— need help? Message us on Telegram",
    },
    footer: {
      forWhom: "Who it's for",
      segments: {
        couples: "Couples",
        parents: "For parents",
        birthday: "Birthday gift",
        partners: "For partners",
      },
      project: "Project",
      blog: "Project news",
      privacy: "Privacy policy (in Russian)",
      socials: "Follow us",
      tagline: "Short animated films based on personal stories — as a gift.",
    },
  },
  packages: {
    title: "Packages and prices",
    names: { 30: "Mini", 60: "Film", 120: "Feature film" },
    length: (s: number) => (s === 30 ? "30 seconds" : s === 60 ? "1 minute" : s === 120 ? "2 minutes" : `${s} seconds`),
    scenes: (n: number) => `${n} scenes of 10 seconds`,
    popular: "Popular",
  },
  about: {
    metaTitle: "About",
    metaDescription:
      "KADR turns personal stories into short animated films given as gifts. Ordering takes 15–20 minutes, and you approve the script before generation.",
    title: "About the project",
    lead: "Short animated films based on personal stories — as a gift.",
    paragraphs: [
      "KADR is a platform that turns personal stories into short animated films given as gifts. The main characters are you and your loved ones: how you met, your family's story, an important occasion.",
      "Ordering takes 15–20 minutes: you answer a few questions about the story, upload photos of the characters and choose the style and length of the film.",
      "An AI scriptwriter turns your story into scenes, and before generation we send you the script on Telegram or WhatsApp — changes before production are free.",
    ],
    videoTitle: "Video about the project",
    videoSoon: "Video coming soon",
    videoPlay: "Watch the video about the project",
    howTitle: "How it works",
    how: [
      { title: "Tell your story", text: "Answer questions about the characters and the occasion, and upload their photos." },
      { title: "Approve the scenes", text: "We send you the script on Telegram or WhatsApp — changes before production are free." },
      { title: "Get your film", text: "The finished film arrives via a personal link to your order." },
    ],
    ctaTitle: "Tell us your story",
  },
  team: {
    metaTitle: "Team",
    metaDescription: "The KADR team: who makes animated films based on personal stories.",
    title: "Our team",
    lead: "The team turning personal stories into animated films.",
    area: "Focus",
    achievement: "Achievements",
    advisors: "Mentors and Advisory Board",
  },
  contacts: {
    metaTitle: "Contacts",
    metaDescription: "How to reach KADR: phone, Telegram, email, Instagram and the founder's business card.",
    title: "Contacts",
    lead: "Orders are placed on the website — and if you have a question, message or call us.",
    site: "Website",
    phone: "Phone",
    telegram: "Telegram",
    email: "Email",
    instagram: "Instagram",
    cardTitle: "Business card",
    cardLead: "Point your phone camera at the QR code to save the contact to your address book.",
    cardAlt: "KADR business card: Arsenii Chupin, CEO & Founder",
    qrAlt: "QR code: save contact",
    saveContact: "Save contact",
    downloadCard: "Download business card",
    cardScan: "Scan to save contact",
  },
  landing: {
    demoBadge: "Demo, not a client order",
    pricesTitle: "Prices",
    faqTitle: "FAQ",
  },
  news: {
    metaTitle: "Project news",
    metaDescription: "The KADR blog: how we are building a platform for animated films based on personal stories.",
    title: "Project news",
    lead: "How we are building KADR: decisions, launches and plans.",
    empty: "The first news is coming soon.",
    draft: "Draft",
    noDate: "No date",
    read: "Read",
    back: "All news",
    rss: "RSS",
    rssTitle: "KADR — project news",
  },
  home: {
    cta: "Order a film",
    seconds: (s: number) => `${s} seconds`,
    privacyLink: "Privacy policy (in Russian)",

    hero: {
      title: "A film about your story — as a gift",
      lead: "Tell us how it all happened. We'll turn it into an animated film starring you.",
      from: (price: string) => `From ${price}`,
      how: "How it works",
      reelFrames: ["First meeting", "First date", "The proposal", "Together"],
      reelLabel: "Frames of a future film — sample reel",
    },

    occasionsTitle: "For any occasion",
    occasions: ["Birthday", "Anniversary", "Valentine's Day", "Wedding", "For parents", "Just because"],

    howTitle: "How it works",
    how: [
      { title: "Tell your story and upload photos", text: "Answer a few questions about the people in it and the occasion." },
      {
        title: "We write the script and send it to you",
        text: "An AI scriptwriter turns your story into scenes, and before generation we send you the script on Telegram or WhatsApp — changes before production are free.",
      },
      { title: "Get your finished film", text: "Watch it together and give it as a gift." },
    ],

    exampleTitle: "Example",
    exampleLead: "A film and the story it was made from.",
    exampleSoon: "An example is coming soon",

    pricesTitle: "Prices",
    duration: (s: number) => (s === 30 ? "30 seconds" : s === 60 ? "1 minute" : s === 120 ? "2 minutes" : `${s} seconds`),
    priceScenes: (scenes: number) => `${scenes} scenes of 10 seconds`,
    popular: "Popular",

    faqTitle: "FAQ",
    faq: {
      wait: {
        q: "How long does it take?",
        // The setting is stored in Russian («5–7 рабочих дней»): keep only the numbers.
        a: (turnaround: string) => {
          const range = turnaround.match(/\d+(\s*[–-]\s*\d+)?/)?.[0];
          if (!range) return "TODO: production time is not set yet.";
          return `Production time: ${range} ${/рабоч/i.test(turnaround) ? "business days" : "days"}.`;
        },
      },
      dislike: {
        q: "What if I don't like the film?",
        a: "TODO: the answer will appear once we decide how revisions and refunds work.",
      },
      photos: {
        q: "What happens to my photos?",
        a: (days: number) =>
          `Photos are used only for your film: AI services Anthropic (script) and Higgsfield (frames and video) use them to make the characters look like you. We delete photos ${days} days after delivering your film, or immediately if the order is cancelled.`,
        more: "Details are in our",
        link: "privacy policy (in Russian)",
      },
      noPhotos: {
        q: "Can I order without photos?",
        a: "No: each character needs at least one photo so they look like themselves in the film. 2–5 clear photos where the face is well visible work best.",
      },
    },

    finalTitle: "Tell us your story",
    finalLead: "A few questions and some photos — we'll do the rest.",
  },
};
