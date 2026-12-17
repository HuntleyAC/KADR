// UTM-метки рекламных ссылок (MailChimp, Instagram). Хранятся в cookie kadr_utm
// (ставит src/proxy.ts) и добавляются к кнопкам заказа — так метки доходят до мастера,
// а Метрика привязывает визиты и цели к источнику. Персональных данных здесь нет.

export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export const UTM_COOKIE = "kadr_utm";
export const UTM_COOKIE_DAYS = 30;

export type Utm = Partial<Record<(typeof UTM_KEYS)[number], string>>;

// Метки внутренних переходов (лендинг партнёров → контакты): для Метрики,
// но cookie с настоящим источником (MailChimp, Instagram) ими не перезаписываем.
export const INTERNAL_SOURCE = "kadr_site";

// Метки из адреса; пустые и слишком длинные отбрасываются. Нет ни одной — null.
export function pickUtm(params: URLSearchParams): Utm | null {
  const utm: Utm = {};
  for (const key of UTM_KEYS) {
    const v = params.get(key)?.trim();
    if (v && v.length <= 100) utm[key] = v;
  }
  return Object.keys(utm).length ? utm : null;
}

export function serializeUtm(utm: Utm): string {
  return new URLSearchParams(utm as Record<string, string>).toString();
}

export function parseUtmCookie(value: string | undefined): Utm | null {
  if (!value) return null;
  try {
    return pickUtm(new URLSearchParams(decodeURIComponent(value)));
  } catch {
    return null;
  }
}

// Добавить метки к ссылке; метки, уже стоящие в ссылке, не трогаются.
export function withUtm(href: string, utm: Utm | null): string {
  if (!utm) return href;
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  for (const [k, v] of Object.entries(utm)) if (v && !params.has(k)) params.set(k, v);
  const q = params.toString();
  return q ? `${path}?${q}` : path!;
}
