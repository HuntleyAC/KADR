// Куда вернуть пользователя после входа. Разрешаем только пути внутри сайта
// ("/orders/1"), иначе ссылку для входа можно было бы использовать для
// перенаправления на чужой сайт.
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
