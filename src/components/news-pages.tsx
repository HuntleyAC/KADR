import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { texts } from "@/content";
import { localePath, type Lang } from "@/lib/i18n";
import { listPosts, type Post } from "@/lib/news";
import { formatPostDate } from "@/lib/news-parse";

// Лента: карточки, новые сверху. Черновики (только в разработке) помечены.
export function NewsListPage({ lang }: { lang: Lang }) {
  const n = texts(lang).news;
  const posts = listPosts(lang);
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-10 px-6 py-12 sm:py-16">
      <header className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-4xl sm:text-5xl">{n.title}</h1>
          <a href={localePath(lang, "/news/rss.xml")} className="text-sm text-zinc-400 hover:text-accent">
            {n.rss}
          </a>
        </div>
        <p className="text-lg text-zinc-400">{n.lead}</p>
      </header>
      {posts.length === 0 ? (
        <p className="card p-8 text-center text-zinc-400" data-testid="news-empty">
          {n.empty}
        </p>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2" data-testid="news-list">
          {posts.map((p) => (
            <li key={p.slug} className="card flex flex-col overflow-hidden transition-colors hover:border-accent">
              {p.cover && (
                // eslint-disable-next-line @next/next/no-img-element -- обложка из public/, размер задаёт карточка
                <img src={p.cover} alt="" loading="lazy" className="aspect-video w-full object-cover" />
              )}
              <Link href={localePath(lang, `/news/${p.slug}`)} className="flex flex-1 flex-col gap-3 p-6">
                <PostMeta post={p} lang={lang} />
                <h2 className="text-2xl leading-snug">{p.title}</h2>
                <p className="text-zinc-400">{p.summary}</p>
                <span className="mt-auto pt-2 text-sm font-semibold text-accent">{n.read} →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export function NewsPostPage({ post, lang }: { post: Post; lang: Lang }) {
  const n = texts(lang).news;
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12 sm:py-16">
      <Link href={localePath(lang, "/news")} className="text-sm text-zinc-400 hover:text-accent">
        ← {n.back}
      </Link>
      <header className="flex flex-col gap-4">
        <PostMeta post={post} lang={lang} />
        <h1 className="text-4xl leading-tight sm:text-5xl">{post.title}</h1>
        <p className="text-lg text-zinc-400">{post.summary}</p>
      </header>
      {post.cover && (
        // eslint-disable-next-line @next/next/no-img-element -- обложка из public/
        <img src={post.cover} alt="" className="w-full rounded-2xl" />
      )}
      <article className="prose-kadr flex flex-col gap-4 leading-8 text-zinc-300" data-testid="news-post">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h2: ({ children }) => <h2 className="mt-4 text-2xl text-foreground">{children}</h2>,
            h3: ({ children }) => <h3 className="mt-3 text-xl font-semibold text-foreground">{children}</h3>,
            ul: ({ children }) => <ul className="list-disc space-y-1 pl-6">{children}</ul>,
            ol: ({ children }) => <ol className="list-decimal space-y-1 pl-6">{children}</ol>,
            strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
            a: ({ children, href }) => (
              <a href={href} className="text-accent underline-offset-4 hover:underline">
                {children}
              </a>
            ),
          }}
        >
          {post.body}
        </ReactMarkdown>
      </article>
    </main>
  );
}

function PostMeta({ post, lang }: { post: Post; lang: Lang }) {
  const n = texts(lang).news;
  const date = formatPostDate(post, lang);
  return (
    <span className="flex items-center gap-3 text-sm text-zinc-500">
      {date ? <time dateTime={post.date}>{date}</time> : <span>{n.noDate}</span>}
      {post.draft && <span className="rounded-full border border-accent/50 px-2 py-0.5 text-xs font-semibold text-accent">{n.draft}</span>}
    </span>
  );
}
