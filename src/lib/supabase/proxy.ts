import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";
import { isAdminEmail } from "@/lib/auth/admin-emails";

// Вызывается из src/proxy.ts на каждом запросе: обновляет сессию (токен живёт
// ограниченное время) и записывает свежие cookie в ответ.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    publicEnv.supabaseUrl(),
    publicEnv.supabasePublishableKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Ничего не вставлять между созданием клиента и этим вызовом:
  // именно он обновляет токен.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Без входа в админку и в заказы — сразу HTTP-редирект на вход. Это удобство,
  // а не защита: доступ всё равно проверяют requireAdmin()/requireUser() и RLS.
  const path = request.nextUrl.pathname;
  // /orders/new открыт всем: там гостю создаётся анонимная сессия (без email).
  const needsLogin = path !== "/orders/new" && ["/admin", "/orders"].some((p) => path === p || path.startsWith(`${p}/`));
  if (!user && needsLogin) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path + request.nextUrl.search);
    const redirect = NextResponse.redirect(login);
    // Не теряем cookie, которые Supabase мог обновить выше.
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  // Вошёл, но не админ — настоящий HTTP 404 (страница «не найдено»).
  // Без этого Next.js успевает отправить статус 200 до того, как страница
  // вызовет notFound(). Решение «кто админ» то же, что в userIsAdmin().
  const isAdminPath = path === "/admin" || path.startsWith("/admin/");
  if (user && isAdminPath && !(user.email_confirmed_at && isAdminEmail(user.email, process.env.ADMIN_EMAILS))) {
    const notFound = NextResponse.rewrite(new URL("/_admin-not-found", request.url), { status: 404 });
    response.cookies.getAll().forEach((c) => notFound.cookies.set(c));
    return notFound;
  }

  return response;
}
