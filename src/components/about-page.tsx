import { texts } from "@/content";
import type { Lang } from "@/lib/i18n";
import { youtubeId } from "@/lib/youtube";
import { Packages } from "@/components/packages";
import { VideoEmbed } from "@/components/video-embed";
import { OrderButton } from "@/components/order-button";
import { ClapperIcon, PenPhotoIcon, PlayIcon } from "@/components/landing/icons";

const STEP_ICONS = [PenPhotoIcon, ClapperIcon, PlayIcon];

// «О проекте»: суть, видео, как это работает, пакеты, кнопка заказа.
export function AboutPage({ lang }: { lang: Lang }) {
  const tx = texts(lang);
  const a = tx.about;
  const videoId = youtubeId(process.env.NEXT_PUBLIC_ABOUT_VIDEO_ID);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-6 py-12 sm:gap-20 sm:py-16">
      <section className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col gap-5">
          <h1 className="text-4xl sm:text-5xl">{a.title}</h1>
          <p className="text-lg text-accent">{a.lead}</p>
          {a.paragraphs.map((p) => (
            <p key={p} className="leading-7 text-zinc-300">
              {p}
            </p>
          ))}
        </div>
        <div aria-label={a.videoTitle} data-testid="about-video">
          {videoId ? (
            <VideoEmbed id={videoId} title={a.videoTitle} playLabel={a.videoPlay} />
          ) : (
            <div className="film-frame grid aspect-video place-items-center rounded-2xl">
              <span className="flex flex-col items-center gap-3 text-zinc-400">
                <PlayIcon className="size-12 text-accent" />
                {a.videoSoon}
              </span>
            </div>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-3xl sm:text-4xl">{a.howTitle}</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {a.how.map((s, i) => {
            const Icon = STEP_ICONS[i];
            return (
              <li key={s.title} className="card flex flex-col gap-3 p-6">
                <span className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl border border-accent/40 text-accent">
                    <Icon />
                  </span>
                  <span className="font-display text-4xl text-zinc-700" aria-hidden>
                    {i + 1}
                  </span>
                </span>
                <span className="text-lg font-semibold">{s.title}</span>
                <span className="text-zinc-400">{s.text}</span>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-3xl sm:text-4xl">{tx.packages.title}</h2>
        <Packages lang={lang} />
      </section>

      <section className="hero-glow flex flex-col items-center gap-6 py-6 text-center">
        <h2 className="text-4xl sm:text-5xl">{a.ctaTitle}</h2>
        <OrderButton lang={lang} testId="about-order" />
      </section>
    </main>
  );
}
