import { t } from "@/content";
import { requireAdmin } from "@/lib/auth/session";

// Страница зависит от сессии: решаем, кого пускать, до показа (без статичной заготовки).
export const instant = false;

export default async function AdminPage() {
  const user = await requireAdmin();

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-6 py-12">
      <h1 className="text-3xl font-semibold">{t.admin.title}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        {t.admin.signedInAs} {user.email}
      </p>
      <p>{t.admin.placeholder}</p>
    </main>
  );
}
