import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { isSegment } from "@/lib/segments";
import { postExists } from "@/lib/news";
import { INTERNAL_SOURCE, pickUtm, serializeUtm, UTM_COOKIE, UTM_COOKIE_DAYS } from "@/lib/utm";

// Лендинги: незнакомый сегмент — настоящий HTTP 404. Страница с частичным пререндером
// успевает отправить статус 200 до notFound() (как с админкой в supabase/proxy.ts).
function unknownLanding(pathname: string): boolean {
  const m = /^(?:\/en)?\/l\/([^/]+)\/?$/.exec(pathname);
  return Boolean(m && !isSegment(m[1]!));
}

// Новости: адрес поста, которого нет (или черновик на проде), — тоже настоящий 404.
function unknownPost(pathname: string): boolean {
  const m = /^(?:\/(en))?\/news\/([^/]+)\/?$/.exec(pathname);
  if (!m || m[2] === "rss.xml") return false;
  return !postExists(m[1] === "en" ? "en" : "ru", m[2]!);
}

export async function proxy(request: NextRequest) {
  if (unknownLanding(request.nextUrl.pathname) || unknownPost(request.nextUrl.pathname)) {
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  }
  const response = await updateSession(request);
  // Пришли по ссылке с UTM — запоминаем метки (последний источник) на 30 дней.
  const utm = pickUtm(request.nextUrl.searchParams);
  if (utm && utm.utm_source !== INTERNAL_SOURCE) {
    response.cookies.set(UTM_COOKIE, serializeUtm(utm), { path: "/", maxAge: UTM_COOKIE_DAYS * 86400, sameSite: "lax" });
  }
  return response;
}

export const config = {
  // Не трогаем статику и картинки — только страницы и API.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
