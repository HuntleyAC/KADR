import "server-only";
import QRCode from "qrcode";
import { OG } from "@/lib/og-fonts";

// QR-код PNG (сервер). Тёмные модули на светлом фоне — так сканируют все камеры.
const options = { errorCorrectionLevel: "M" as const, margin: 2, color: { dark: OG.bg, light: "#ffffff" } };

export function qrPng(text: string, width = 600): Promise<Buffer> {
  return QRCode.toBuffer(text, { ...options, width, type: "png" });
}

export function qrDataUrl(text: string, width = 600): Promise<string> {
  return QRCode.toDataURL(text, { ...options, width });
}
