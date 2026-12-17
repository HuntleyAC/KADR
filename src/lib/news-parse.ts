// Разбор поста: frontmatter между строками «---» (простые пары «ключ: значение») и Markdown.

export type Post = {
  slug: string;
  lang: "ru" | "en";
  title: string;
  date: string;
  // Время даты в мс; null — даты нет ([ЗАПОЛНИТЬ]), такой пост может быть только черновиком.
  time: number | null;
  summary: string;
  cover: string | null;
  draft: boolean;
  body: string;
};

function unquote(v: string): string {
  const t = v.trim();
  return (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")) ? t.slice(1, -1) : t;
}

export function parseFrontmatter(source: string): { data: Record<string, string>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!m) throw new Error("нет frontmatter (блока между строками ---)");
  const data: Record<string, string> = {};
  for (const line of m[1]!.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const i = line.indexOf(":");
    if (i < 1) throw new Error(`непонятная строка frontmatter: ${line}`);
    data[line.slice(0, i).trim()] = unquote(line.slice(i + 1));
  }
  return { data, body: m[2]!.trim() };
}

// Имя файла: {slug}.{lang}.md. Ошибки — с именем файла, чтобы сборка показала, что чинить.
export function parsePost(file: string, source: string): Post {
  const fm = /^([a-z0-9-]+)\.(ru|en)\.md$/.exec(file);
  if (!fm) throw new Error(`${file}: имя должно быть вида slug.ru.md или slug.en.md`);
  const [, slug, fileLang] = fm;
  try {
    const { data, body } = parseFrontmatter(source);
    for (const key of ["title", "date", "lang", "summary", "draft"]) {
      if (!(key in data)) throw new Error(`нет поля ${key}`);
    }
    if (data.lang !== fileLang) throw new Error(`lang: ${data.lang}, а в имени файла — ${fileLang}`);
    if (data.draft !== "true" && data.draft !== "false") throw new Error("draft должен быть true или false");
    const draft = data.draft === "true";
    const time = /^\d{4}-\d{2}-\d{2}$/.test(data.date!) ? Date.parse(`${data.date}T00:00:00Z`) : NaN;
    // Опубликованный пост без настоящей даты — ошибка сборки, чтобы дату не забыли.
    if (!draft && Number.isNaN(time)) throw new Error(`опубликован (draft: false), но date не в формате ГГГГ-ММ-ДД: ${data.date}`);
    return {
      slug: slug!,
      lang: fileLang as "ru" | "en",
      title: data.title!,
      date: data.date!,
      time: Number.isNaN(time) ? null : time,
      summary: data.summary!,
      cover: data.cover?.trim() || null,
      draft,
      body,
    };
  } catch (e) {
    throw new Error(`src/content/news/${file}: ${(e as Error).message}`);
  }
}

export function formatPostDate(post: Pick<Post, "time">, lang: "ru" | "en"): string | null {
  if (post.time === null) return null;
  return new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(post.time);
}
