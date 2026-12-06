import { t } from "@/content";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <p className="text-sm uppercase tracking-widest text-zinc-500">
        {t.home.comingSoon}
      </p>
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
        {t.brand.name}
      </h1>
      <p className="text-xl text-zinc-600 dark:text-zinc-400">
        {t.brand.tagline}
      </p>
      <p className="max-w-xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
        {t.home.lead}
      </p>
    </main>
  );
}
