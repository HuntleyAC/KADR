import "server-only";

// Сообщение админу в Telegram. Токен бота — только на сервере.
// Нет TELEGRAM_BOT_TOKEN или TELEGRAM_ADMIN_CHAT_ID — тихо пропускаем
// (так работают тесты и локальная разработка). Сбой отправки не ломает
// действие, которое её вызвало: только запись в лог.
export async function notifyAdmin(text: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  if (!token || !chatId) {
    console.info("telegram: уведомление пропущено — бот не настроен");
    return false;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { description?: string };
      // В лог — только код и описание от Telegram, без адреса запроса (в нём токен).
      console.warn(`telegram: не отправлено (${res.status} ${body.description ?? ""})`);
      return false;
    }
    return true;
  } catch (e) {
    console.warn(`telegram: не отправлено (${e instanceof Error ? e.name : "ошибка сети"})`);
    return false;
  }
}
