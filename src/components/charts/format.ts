/** Number and date formats shared by the charts. Pure, so server and client agree. */

/** Rounded, for tiles and bar labels: $3,700, $12.5K, $48.20. */
export function moneyShort(amount: number, currency: string): string {
  const whole = amount >= 100 || Number.isInteger(amount);
  return new Intl.NumberFormat("en-US", { style: "currency", currency, notation: amount >= 10_000 ? "compact" : "standard", maximumFractionDigits: whole ? 0 : 2, minimumFractionDigits: whole ? 0 : 2 }).format(amount);
}

/** Exact: $30, $55.40, $131.11. Cents always show as two digits. */
export function moneyFull(amount: number, currency: string): string {
  const whole = Number.isInteger(Math.round(amount * 100) / 100);
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: whole ? 0 : 2, minimumFractionDigits: whole ? 0 : 2 }).format(amount);
}

/** For axis ticks: whole amounts once the scale reaches 10. */
export function moneyTick(amount: number, max: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, notation: max >= 10_000 ? "compact" : "standard", maximumFractionDigits: max >= 10 ? 0 : 2 }).format(amount);
}

export function count(value: number): string {
  return new Intl.NumberFormat("en-US", { notation: value >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);
}

/** "24 Nov" from "2026-11-24". */
export function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** A clean axis maximum: 1, 2, 2.5 or 5 times a power of ten, at or above the value. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= value) return step * power;
  return 10 * power;
}
