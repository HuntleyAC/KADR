import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Шрифты для next/og (OG-картинки, визитка): встроенный шрифт не знает кириллицу и ₸.
export async function ogFonts() {
  const dir = join(process.cwd(), "src/assets/fonts");
  const [regular, semibold, display] = await Promise.all([
    readFile(join(dir, "Inter-Regular.ttf")),
    readFile(join(dir, "Inter-SemiBold.ttf")),
    readFile(join(dir, "PlayfairDisplay-SemiBold.ttf")),
  ]);
  return [
    { name: "Inter", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Inter", data: semibold, weight: 600 as const, style: "normal" as const },
    { name: "Playfair", data: display, weight: 600 as const, style: "normal" as const },
  ];
}

// Цвета темы «тёплый кинозал» (те же, что в globals.css).
export const OG = { bg: "#15131f", surface: "#1d1a2a", line: "#34304a", text: "#f3ede4", muted: "#b3aca2", accent: "#ff5a36" };
