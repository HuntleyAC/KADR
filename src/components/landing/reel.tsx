// Место под демо-видео первого экрана. Когда видео будет — положить файл в public/
// и указать путь в DEMO_VIDEO_SRC: оно пойдёт зацикленным и без звука.
// Пока видео нет — лента из кадров-заглушек в рамке киноплёнки (движение — в globals.css, .reel-track).
import { t } from "@/content";

export const DEMO_VIDEO_SRC: string | null = null;

// Тёплые «сцены»-заглушки: градиент неба и простые фигуры, без картинок.
const FRAMES = [
  "radial-gradient(circle at 70% 35%, #ffb36b 0 9%, transparent 10%), linear-gradient(180deg, #3a2448 0%, #b2533e 70%, #2a1f2f 71%)",
  "radial-gradient(circle at 30% 30%, #f3ede4 0 5%, transparent 6%), linear-gradient(180deg, #1c2442 0%, #3c2c5c 65%, #191424 66%)",
  "radial-gradient(circle at 50% 75%, #ff5a36 0 7%, transparent 8%), linear-gradient(180deg, #4a2a3a 0%, #8a4a4a 60%, #2a1a22 61%)",
  "radial-gradient(circle at 60% 40%, #ffd6a0 0 12%, transparent 13%), linear-gradient(180deg, #5a3a2a 0%, #c27a4a 55%, #3a2620 56%)",
];

export function HeroReel() {
  if (DEMO_VIDEO_SRC) {
    return (
      <div className="film-frame overflow-hidden rounded-2xl">
        <video src={DEMO_VIDEO_SRC} autoPlay muted loop playsInline className="aspect-video w-full object-cover" />
      </div>
    );
  }
  const labels = t.home.hero.reelFrames;
  // Кадры дважды подряд: лента едет на половину длины и бесшовно начинается заново.
  const frames = [...labels, ...labels];
  return (
    <figure className="film-frame overflow-hidden rounded-2xl" aria-label={t.home.hero.reelLabel} role="img">
      <div className="film-perf-edge" />
      <div className="overflow-hidden py-2">
        <div className="reel-track flex w-max gap-2 px-1">
          {frames.map((label, i) => (
            <div
              key={i}
              aria-hidden
              className="relative aspect-[4/3] w-36 shrink-0 overflow-hidden rounded-md sm:w-48"
              style={{ background: FRAMES[i % FRAMES.length] }}
            >
              <span className="absolute bottom-1.5 left-2 text-[11px] font-medium text-white/85">{label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="film-perf-edge" />
    </figure>
  );
}
