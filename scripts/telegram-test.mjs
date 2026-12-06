// Пробное уведомление админу: npm run telegram:test
// Берёт TELEGRAM_BOT_TOKEN и TELEGRAM_ADMIN_CHAT_ID из .env.local, токен не печатает.
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
if (!token || !chatId) {
  console.error(`Не заполнено в .env.local: ${[!token && "TELEGRAM_BOT_TOKEN", !chatId && "TELEGRAM_ADMIN_CHAT_ID"].filter(Boolean).join(", ")}`);
  process.exit(1);
}
try {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: "KADR: пробное уведомление. Так будут приходить новые заказы." }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  if (!data.ok) {
    console.error(`Telegram ответил ошибкой: ${data.description ?? res.status}`);
    process.exit(1);
  }
  console.log("✓ Сообщение отправлено — проверьте Telegram.");
} catch (e) {
  console.error(`Не удалось связаться с Telegram (${e?.name ?? "ошибка сети"}).`);
  process.exit(1);
}
