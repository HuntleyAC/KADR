// Яндекс Метрика: ID из NEXT_PUBLIC_YM_ID (только цифры), включается только в production.
// В Метрику уходят только события (цели) без параметров — имени, телефона, истории
// и фото там нет.

export function ymId(raw = process.env.NEXT_PUBLIC_YM_ID): number | null {
  const v = raw?.trim() ?? "";
  return /^\d{5,12}$/.test(v) ? Number(v) : null;
}

export function metrikaEnabled(nodeEnv = process.env.NODE_ENV, raw = process.env.NEXT_PUBLIC_YM_ID): boolean {
  return nodeEnv === "production" && ymId(raw) !== null;
}

// Где Метрику не загружаем совсем: админка, вход и личные ссылки на заказ (/o/токен —
// токен в адресе нельзя отправлять третьим лицам).
const EXCLUDED = [/^\/admin(\/|$)/, /^\/login(\/|$)/, /^\/auth\//, /^\/o\//];

export function trackablePath(pathname: string): boolean {
  return !EXCLUDED.some((re) => re.test(pathname));
}

export const GOALS = ["cta_order_click", "order_wizard_start", "order_submitted", "vcard_download"] as const;
export type Goal = (typeof GOALS)[number] | `landing_view_${string}`;

type Ym = (id: number, method: string, ...args: unknown[]) => void;

// Отправить цель. Без Метрики (разработка, нет ID, исключённая страница) — ничего не делает.
export function goal(name: Goal): void {
  if (typeof window === "undefined") return;
  const id = ymId();
  const ym = (window as unknown as { ym?: Ym }).ym;
  if (id && ym) ym(id, "reachGoal", name);
}
