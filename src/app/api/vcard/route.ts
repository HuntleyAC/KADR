import { buildVCard, cardData, langParam } from "@/lib/vcard";

// Контакт основателя файлом .vcf (vCard 3.0): «Сохранить контакт» и QR-код ведут сюда.
export async function GET(request: Request) {
  const lang = langParam(request.url);
  return new Response(buildVCard(cardData(lang)), {
    headers: {
      "content-type": "text/vcard; charset=utf-8",
      "content-disposition": `attachment; filename="kadr-${lang === "en" ? "arsenii-chupin" : "chupin-arsenii"}.vcf"`,
      "cache-control": "public, max-age=3600",
    },
  });
}
