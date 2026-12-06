// Шаги мастера и куда вести клиента по списку незаполненного из базы
// (order_missing_fields).
export const STEPS = [
  { n: 1, key: "occasion" },
  { n: 2, key: "story" },
  { n: 3, key: "heroes" },
  { n: 4, key: "style" },
  { n: 5, key: "duration" },
  { n: 6, key: "voice" },
  { n: 7, key: "contacts" },
  { n: 8, key: "consent" },
] as const;

export const LAST_STEP = STEPS.length;

// Код из order_missing_fields → номер шага, где это заполняется.
const MISSING_TO_STEP: Record<string, number> = {
  occasion: 1,
  story: 2,
  heroes: 3,
  photos: 3,
  style: 4,
  duration: 5,
  contacts: 7,
  consent: 8,
};

export function stepForMissing(missing: string[]): number | null {
  const steps = missing.map((m) => MISSING_TO_STEP[m]).filter((n): n is number => Boolean(n));
  return steps.length ? Math.min(...steps) : null;
}

export function parseStep(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= LAST_STEP ? n : null;
}
