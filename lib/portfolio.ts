import "server-only";
import { randomUUID } from "node:crypto";
import { fxRate, getQuote, Quote } from "./quotes";
import { getSettings } from "./settings";
import { quoteCurrency } from "./sizing";
import { readStore, writeStore } from "./store";
import { AssetClass, guessClass, UNIVERSE } from "./universe";

export interface Position {
  id: string; symbol: string; name: string; cls: AssetClass; currency: string; dir: 1 | -1;
  date: string; price: number; qty: number; stop: number | null; target: number | null; at: number; checked: number;
}

// Записите вървят един след друг, за да не се изгуби промяна
let chain: Promise<unknown> = Promise.resolve();
const locked = <T,>(fn: () => Promise<T>): Promise<T> => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
export const listPositions = async () => (await readStore<Position[]>("portfolio.json")) || [];
export const editPositions = <T,>(fn: (l: Position[]) => T) => locked(async () => { const l = await listPositions(), r = fn(l); await writeStore("portfolio.json", l); return r; });

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));

/** Проверява и записва. Връща текст на грешка или null. */
export async function savePosition(b: Record<string, unknown>): Promise<string | null> {
  const symbol = String(b.symbol || "").trim().toUpperCase(), dir = Number(b.dir) === -1 ? -1 : 1, date = String(b.date || "");
  const price = num(b.price), qty = num(b.qty), stop = num(b.stop), target = num(b.target);
  if (!/^[A-Z0-9.^=-]{1,20}$/.test(symbol)) return "Избери актив от търсачката.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(Date.parse(date) <= Date.now() + 864e5) || Date.parse(date) < 0) return "Провери датата.";
  if (!(price! > 0) || !Number.isFinite(price)) return "Цената трябва да е по-голяма от 0.";
  if (!(qty! > 0) || !Number.isFinite(qty)) return "Количеството трябва да е по-голямо от 0.";
  if (stop !== null && !(stop > 0 && Number.isFinite(stop))) return "Провери стопа.";
  if (target !== null && !(target > 0 && Number.isFinite(target))) return "Провери целта.";
  if (stop !== null && target !== null && (target - stop) * dir <= 0) return dir > 0 ? "При покупка целта трябва да е над стопа." : "При продажба целта трябва да е под стопа.";
  const q = await getQuote(symbol).catch(() => null);
  if (!q) return "Няма данни за този символ.";
  const u = UNIVERSE.find((x) => x.symbol === symbol), cls = u?.cls || guessClass(symbol);
  const name = u?.name || String(b.name || symbol).slice(0, 80), id = typeof b.id === "string" ? b.id : null;
  return editPositions((l) => {
    const old = id ? l.find((p) => p.id === id) : undefined;
    if (id && !old) return "Тази позиция вече я няма.";
    const p: Position = { id: old?.id || randomUUID(), symbol, name, cls, currency: quoteCurrency(symbol, cls, q.currency), dir, date, price: price!, qty: qty!, stop, target, at: old?.at || Date.now(), checked: Date.now() };
    if (old) Object.assign(old, p); else l.push(p);
    return null;
  });
}

export interface LivePosition extends Position { now: number | null; value: number | null; pl: number | null; plPct: number | null; share: number; risk: number | null }

export async function livePortfolio() {
  const [list, s] = await Promise.all([listPositions(), getSettings()]);
  const quotes = new Map<string, Quote>(), rates = new Map<string, number>();
  await Promise.all([
    ...[...new Set(list.map((p) => p.symbol))].map((x) => getQuote(x).then((q) => quotes.set(x, q)).catch(() => {})),
    ...[...new Set(list.map((p) => p.currency))].map((c) => fxRate(c, s.currency).then((r) => rates.set(c, r)).catch(() => {})),
  ]);
  // Всичко е във валутата на сметката, по днешния курс
  const rows: LivePosition[] = list.map((p) => {
    const now = quotes.get(p.symbol)?.price ?? null, r = rates.get(p.currency);
    if (now === null || r === undefined) return { ...p, now, value: null, pl: null, plPct: null, share: 0, risk: null };
    return {
      ...p, now, value: p.qty * now * r, pl: p.dir * (now - p.price) * p.qty * r, plPct: p.dir * (now / p.price - 1), share: 0,
      risk: p.stop === null ? null : Math.max(0, p.dir * (now - p.stop) * p.qty * r),
    };
  });
  const ok = rows.filter((r) => r.value !== null), value = ok.reduce((a, r) => a + r.value!, 0), pl = ok.reduce((a, r) => a + r.pl!, 0);
  for (const r of ok) r.share = value ? r.value! / value : 0;
  const cost = ok.reduce((a, r) => a + r.price * r.qty * rates.get(r.currency)!, 0), by = new Map<string, { name: string; share: number }>(), cl = new Map<AssetClass, number>();
  for (const r of ok) { const x = by.get(r.symbol) || { name: r.name, share: 0 }; x.share += r.share; by.set(r.symbol, x); cl.set(r.cls, (cl.get(r.cls) || 0) + r.share); }
  return {
    rows, currency: s.currency, account: s.account, value, cost, pl, plPct: cost ? pl / cost : 0, risk: ok.reduce((a, r) => a + (r.risk || 0), 0),
    noStop: ok.filter((r) => r.stop === null).length, failed: rows.length - ok.length,
    heavy: [...by.values()].filter((x) => x.share > 0.2 && by.size > 1), classes: [...cl].map(([cls, share]) => ({ cls, share })).sort((a, b) => b.share - a.share),
  };
}
export type LivePortfolio = Awaited<ReturnType<typeof livePortfolio>>;
