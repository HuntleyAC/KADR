// Разбор списка админов из ADMIN_EMAILS ("a@x.kz, B@y.kz") и проверка email.
// Отдельный модуль без зависимостей от Next.js — чтобы его можно было тестировать.

export function parseAdminEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    // Кавычки вокруг адресов — частая ошибка при вводе в интерфейсе Vercel.
    .map((e) => e.trim().replace(/^["']+|["']+$/g, "").trim().toLowerCase())
    .filter((e) => e.length > 0);
}

export function isAdminEmail(email: string | null | undefined, raw: string | undefined): boolean {
  if (!email) return false;
  return parseAdminEmails(raw).includes(email.trim().toLowerCase());
}
