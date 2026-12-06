// Узнать TELEGRAM_ADMIN_CHAT_ID, не показывая токен:
//   1) впишите TELEGRAM_BOT_TOKEN в .env.local;
//   2) откройте своего бота в Telegram и отправьте ему любое сообщение (например, /start);
//   3) npm run telegram:chat-id
// Скрипт берёт токен из .env.local и печатает только чаты, которые написали боту.
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN в .env.local пуст.");
  process.exit(1);
}

let data;
try {
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, { signal: AbortSignal.timeout(10000) });
  data = await res.json();
} catch (e) {
  // Без адреса запроса — в нём токен.
  console.error(`Не удалось связаться с Telegram (${e?.name ?? "ошибка сети"}).`);
  process.exit(1);
}
if (!data.ok) {
  console.error(`Telegram ответил ошибкой: ${data.description ?? "неизвестно"}. Проверьте токен.`);
  process.exit(1);
}

const chats = new Map();
for (const u of data.result ?? []) {
  const chat = (u.message ?? u.edited_message ?? u.channel_post ?? u.my_chat_member)?.chat;
  if (chat) chats.set(chat.id, chat);
}
if (!chats.size) {
  console.log("Боту ещё никто не писал. Отправьте боту сообщение в Telegram и запустите снова.");
  process.exit(1);
}
for (const c of chats.values()) {
  const who = c.username ? `@${c.username}` : [c.first_name, c.last_name, c.title].filter(Boolean).join(" ");
  console.log(`TELEGRAM_ADMIN_CHAT_ID=${c.id}   (${c.type}: ${who})`);
}
