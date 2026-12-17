import type { Tr } from "./i18n";

export function fmtPrice(v: number | null | undefined, currency = "USD") {
  if (v == null || !isFinite(v)) return "—";
  const digits = v < 0.001 ? 8 : v < 0.1 ? 6 : v < 2 ? 4 : v < 20 ? 3 : 2;
  const s = v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (!currency) return s; // валутните двойки нямат знак за пари
  const sym = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : "";
  return sym ? `${sym}${s}` : `${s} ${currency}`;
}

export function fmtPct(v: number | null | undefined, digits = 1, sign = true) {
  if (v == null || !isFinite(v)) return "—";
  const s = (v * 100).toFixed(digits);
  return `${sign && v > 0 ? "+" : ""}${s}%`;
}

export function fmtMoney(v: number, currency = "USD") {
  const sym = currency === "USD" ? "$" : currency === "EUR" ? "€" : "";
  return `${v < 0 ? "-" : ""}${sym}${Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function cls(v: number | null | undefined) {
  if (v == null) return "";
  return v > 0 ? "up" : v < 0 ? "down" : "";
}

export function fmtDuration(days: number, perYear: number, tr: Tr) {
  const months = (days / perYear) * 12;
  if (months < 1) return tr`~${Math.max(1, Math.round((days / perYear) * 52))} седм.`;
  if (months < 18) return tr`~${Math.round(months)} мес.`;
  return tr`~${(months / 12).toFixed(1)} год.`;
}

export function timeAgo(ms: number, tr: Tr) {
  const m = Math.max(1, Math.round((Date.now() - ms) / 60000));
  if (m < 60) return tr`преди ${m} мин`;
  const h = Math.round(m / 60);
  if (h < 48) return tr`преди ${h} ч`;
  return tr`преди ${Math.round(h / 24)} дни`;
}
