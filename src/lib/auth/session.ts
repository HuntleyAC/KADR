import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "./admin-emails";
import { ordersOpen } from "@/lib/orders/orders-open";

// Текущий пользователь. getUser() сверяет токен с сервером Supabase,
// поэтому подделать cookie не получится.
// cache: шапка спрашивает пользователя дважды (меню компьютера и телефона) — один запрос.
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

// Для страниц клиента: если не вошёл — на /login, затем обратно.
export async function requireUser(next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

type MaybeUser = Awaited<ReturnType<typeof getCurrentUser>>;

// Админ = email из ADMIN_EMAILS И email подтверждён (вход по ссылке из письма).
// Без второго условия кто-то мог бы зарегистрироваться с адресом админа через API.
export function userIsAdmin(user: MaybeUser) {
  return Boolean(user?.email_confirmed_at) && isAdminEmail(user?.email, process.env.ADMIN_EMAILS);
}

// Может ли пользователь начать и оформить заказ: заказы открыты (ORDERS_OPEN)
// или это админ — он проверяет весь путь до запуска.
export function userCanOrder(user: MaybeUser) {
  return ordersOpen() || userIsAdmin(user);
}

export async function isCurrentUserAdmin() {
  return userIsAdmin(await getCurrentUser());
}

// Единственная точка проверки админа. Вызывать в начале КАЖДОЙ админской
// страницы, server action и route handler — до использования createAdminClient().
// Не-админу показываем 404, чтобы не раскрывать, что админка существует.
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (!userIsAdmin(user)) notFound();
  return user;
}
