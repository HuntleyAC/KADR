export function orderNumber(n: number): string {
  return `KADR-${n}`;
}

const kzt = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

export function formatKzt(amount: number): string {
  // ru-RU ставит неразрывный пробел между разрядами: 45 000 ₸
  return `${kzt.format(amount)} ₸`;
}

export function scenesFor(durationSec: number, sceneSeconds = 10): number {
  return Math.round(durationSec / sceneSeconds);
}
