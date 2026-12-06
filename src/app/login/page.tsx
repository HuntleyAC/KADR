import { redirect } from "next/navigation";
import { t } from "@/content";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/safe-next";
import { LoginForm } from "./login-form";

// Страница зависит от сессии: решаем, кого пускать, до показа (без статичной заготовки).
export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);

  // Уже вошёл — сразу туда, куда шёл.
  if (await getCurrentUser()) redirect(next);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <h1 className="text-3xl font-semibold">{t.login.title}</h1>
      <p className="max-w-sm text-zinc-600 dark:text-zinc-400">
        {next.startsWith("/orders") ? t.login.wizardLead : t.login.lead}
      </p>
      <LoginForm next={next} linkError={params.error === "link"} />
    </main>
  );
}
