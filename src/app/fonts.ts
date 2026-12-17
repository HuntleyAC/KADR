import { Inter, Playfair_Display } from "next/font/google";

export const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
});

// Заголовки — с засечками (Fraunces не умеет кириллицу, Playfair Display — умеет).
export const display = Playfair_Display({
  variable: "--font-display-serif",
  subsets: ["latin", "cyrillic"],
  weight: ["500", "600", "700"],
});

export const htmlClass = `dark ${inter.variable} ${display.variable} h-full antialiased`;
