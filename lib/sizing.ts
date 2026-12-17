import type { AssetClass } from "./universe";

/** Валутата, в която е печалбата. При EURUSD=X това е USD. */
export const quoteCurrency = (symbol: string, cls: AssetClass, currency: string) =>
  cls === "forex" ? (symbol.replace("=X", "").slice(-3) || "USD") : currency || "USD";

export interface SizeInput { cls: AssetClass; account: number; riskPct: number; entry: number; stop: number; rate: number; cost?: number }
export interface SizeResult {
  qty: number; lots: number | null; value: number; share: number; risk: number; riskPct: number; dir: 1 | -1;
  fractional: boolean; capped: boolean; leverage: boolean; tooSmall: boolean; big: boolean;
}

/** Закръгляме винаги НАДОЛУ, за да не рискуваш повече, отколкото си избрал. */
const floorTo = (v: number, step: number) => Math.floor(v / step + 1e-9) * step;

/**
 * rate: колко струва 1 единица от валутата на актива във валутата на сметката.
 * Рискът включва и приблизителната такса. Без заем: позицията не може да е по-голяма от сметката (освен при Forex).
 */
export function positionSize({ cls, account, riskPct, entry, stop, rate, cost = 0 }: SizeInput): SizeResult | null {
  if (![account, riskPct, entry, stop, rate].every((v) => Number.isFinite(v) && v > 0) || entry === stop) return null;
  const perUnit = (Math.abs(entry - stop) + entry * cost) * rate, unit = entry * rate;
  let raw = (account * riskPct) / 100 / perUnit;
  const capped = cls !== "forex" && raw * unit > account;
  if (capped) raw = account / unit;
  // Под 1 цяла акция: показваме част от акция, защото много брокери продават и части
  const shares = cls === "stock" || cls === "index", fractional = shares && raw < 1;
  const step = cls === "forex" ? 1000 : shares ? (fractional ? 0.01 : 1) : 10 ** (Math.floor(Math.log10(raw)) - 3);
  const qty = Number(floorTo(raw, step).toPrecision(12)), value = qty * unit, risk = qty * perUnit;
  return {
    qty, lots: cls === "forex" ? qty / 100_000 : null, value, share: value / account, risk, riskPct: (risk / account) * 100,
    dir: entry > stop ? 1 : -1, fractional, capped, leverage: cls === "forex" && value > account, tooSmall: qty <= 0, big: cls !== "forex" && value / account > 0.2,
  };
}
