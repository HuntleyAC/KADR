import { ImageResponse } from "next/og";
import { texts } from "@/content";
import type { Lang } from "@/lib/i18n";
import { OG, ogFonts } from "@/lib/og-fonts";

export const ogSize = { width: 1200, height: 630 };

// Картинка для соцсетей (og:image): логотип, слоган, описание — на языке страницы.
export async function renderOgImage(lang: Lang) {
  const tx = texts(lang);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: OG.bg, color: OG.text, fontFamily: "Inter" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, fontFamily: "Playfair", fontSize: 56 }}>
          KADR
          <div style={{ width: 14, height: 14, borderRadius: 7, background: OG.accent }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontFamily: "Playfair", fontSize: 72, lineHeight: 1.1, maxWidth: 1000 }}>{tx.home.hero.title}</div>
          <div style={{ fontSize: 30, color: OG.muted, maxWidth: 960 }}>{tx.meta.description}</div>
        </div>
        <div style={{ display: "flex", height: 14, background: OG.accent, borderRadius: 7, width: 220 }} />
      </div>
    ),
    { ...ogSize, fonts: await ogFonts() },
  );
}
