// ID видео YouTube (11 символов) из переменной окружения; что-то другое — null (покажем заглушку).
export function youtubeId(raw: string | undefined): string | null {
  const id = raw?.trim() ?? "";
  return /^[\w-]{11}$/.test(id) ? id : null;
}
