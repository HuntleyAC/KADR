import { langParam, vcardUrl } from "@/lib/vcard";
import { qrPng } from "@/lib/qr";

// QR-код (PNG) на ссылку /api/vcard: камера телефона откроет и сохранит контакт.
export async function GET(request: Request) {
  const png = await qrPng(vcardUrl(langParam(request.url)));
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" },
  });
}
