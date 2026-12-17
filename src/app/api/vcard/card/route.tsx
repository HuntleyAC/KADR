import { ImageResponse } from "next/og";
import { texts } from "@/content";
import { cardData, langParam, vcardUrl } from "@/lib/vcard";
import { qrDataUrl } from "@/lib/qr";
import { OG, ogFonts } from "@/lib/og-fonts";

// Картинка-визитка 1050×600 (PNG): логотип KADR, имя, должность, контакты и QR на .vcf.
export async function GET(request: Request) {
  const lang = langParam(request.url);
  const c = cardData(lang);
  const qr = await qrDataUrl(vcardUrl(lang), 440);
  const site = c.url.replace(/^https?:\/\//, "");

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: OG.bg, color: OG.text, fontFamily: "Inter", padding: 64 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, fontFamily: "Playfair", fontSize: 52 }}>
            KADR
            <div style={{ width: 12, height: 12, borderRadius: 6, background: OG.accent }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontFamily: "Playfair", fontSize: 56 }}>{c.fullName}</div>
            <div style={{ fontSize: 30, fontWeight: 600, color: OG.accent }}>{c.title}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 26, color: OG.muted }}>
            <div>{c.phone}</div>
            {c.email && <div>{c.email}</div>}
            <div>{site}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- next/og рисует только <img> */}
          <img src={qr} width={300} height={300} alt="" style={{ borderRadius: 16 }} />
          <div style={{ fontSize: 20, color: OG.muted }}>{texts(lang).contacts.cardScan}</div>
        </div>
        <div style={{ position: "absolute", left: 0, bottom: 0, width: "100%", height: 10, background: OG.accent, display: "flex" }} />
      </div>
    ),
    { width: 1050, height: 600, fonts: await ogFonts() },
  );
}
