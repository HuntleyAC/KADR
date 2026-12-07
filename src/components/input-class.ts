// Классы поля ввода. Отдельный модуль без "use client": серверная страница,
// взявшая строку из клиентского модуля, получает вместо неё служебную ссылку.
export const inputClass =
  "w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base placeholder:text-zinc-500 transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent dark:border-zinc-700 dark:bg-zinc-900";
