import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";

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
  const needsLogin = ["/admin", "/orders"].some((p) => path === p || path.startsWith(`${p}/`));
  if (!user && needsLogin) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path + request.nextUrl.search);
    const redirect = NextResponse.redirect(login);
    // Не теряем cookie, которые Supabase мог обновить выше.
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}
