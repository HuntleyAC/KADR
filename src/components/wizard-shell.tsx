import Link from "next/link";
import { t } from "@/content";
import { LAST_STEP } from "@/lib/orders/steps";

export function WizardShell({
  orderId,
  step,
  title,
  lead,
  children,
}: {
  orderId: string;
  step: number;
  title: string;
  lead?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10">
      <nav aria-label={t.wizard.stepOf(step, LAST_STEP)} className="flex flex-col gap-3">
        <p className="text-sm text-zinc-500">{t.wizard.stepOf(step, LAST_STEP)}</p>
        <ol className="flex gap-1">
          {t.wizard.steps.map((label, i) => (
            <li key={label} className="flex-1">
              <Link
                href={`/orders/${orderId}/step/${i + 1}`}
                title={label}
                aria-current={i + 1 === step ? "step" : undefined}
                className={`block h-1.5 rounded-full ${i + 1 <= step ? "bg-foreground" : "bg-zinc-200 dark:bg-zinc-800"}`}
              >
                <span className="sr-only">{label}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{title}</h1>
        {lead && <p className="text-zinc-600 dark:text-zinc-400">{lead}</p>}
      </header>
      {children}
    </main>
  );
}

export function StepNav({ orderId, step, children }: { orderId: string; step: number; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 pt-2">
      {step > 1 ? (
        <Link href={`/orders/${orderId}/step/${step - 1}`} className="text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400">
          ← {t.wizard.back}
        </Link>
      ) : (
        <span />
      )}
      {children}
    </div>
  );
}
