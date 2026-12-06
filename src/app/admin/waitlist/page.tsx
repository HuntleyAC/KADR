import { t } from "@/content";
import { requireAdmin } from "@/lib/auth/session";
import { getWaitlist } from "@/lib/admin/queries";

export const instant = false;

export default async function AdminWaitlistPage() {
  await requireAdmin();
  const { entries, total, lastWeek } = await getWaitlist();
  const w = t.admin.waitlist;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <h1 className="text-3xl font-semibold">{w.title}</h1>
      <dl className="flex gap-10" data-testid="waitlist-counts">
        <div>
          <dt className="text-sm text-zinc-500">{w.total}</dt>
          <dd className="text-3xl font-semibold" data-testid="waitlist-total">{total}</dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-500">{w.lastWeek}</dt>
          <dd className="text-3xl font-semibold" data-testid="waitlist-week">{lastWeek}</dd>
        </div>
      </dl>
      {/* Обычная ссылка (не Link): файл отдаёт route handler. */}
      <a href="/admin/waitlist/csv" download className="w-fit rounded-lg border border-zinc-300 px-4 py-2 dark:border-zinc-700">
        {w.csv}
      </a>
      {entries.length === 0 ? (
        <p className="text-zinc-500">{w.empty}</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-zinc-500">
            <tr>
              <th className="py-2 pr-4 font-normal">{w.email}</th>
              <th className="py-2 font-normal">{w.date}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.email} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="py-2 pr-4">{e.email}</td>
                <td className="py-2">{new Date(e.created_at).toLocaleString("ru-RU")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
