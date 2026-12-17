import { ogSize, renderOgImage } from "@/lib/og-image";

export const alt = "KADR — an AI film based on your story";
export const size = ogSize;
export const contentType = "image/png";

export default function Image() {
  return renderOgImage("en");
}
