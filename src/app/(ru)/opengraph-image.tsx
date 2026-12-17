import { ogSize, renderOgImage } from "@/lib/og-image";

export const alt = "KADR — AI-фильм по вашей истории";
export const size = ogSize;
export const contentType = "image/png";

export default function Image() {
  return renderOgImage("ru");
}
