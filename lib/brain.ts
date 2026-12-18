import { AssetClass, CLASS_LABEL, UNIVERSE } from "./universe";
import { Candle } from "./indicators";
import { fetchYahooHistory } from "./market";
import { dayOf, FEATURES, fwd, learn, Learned, Params, predict, prepare, Prepared, regimeOk, Series } from "./model";
import { readStore, writeStore } from "./store";
import { updateJournal } from "./journal";
import { earningsDate } from "./extras";
import { checkAlerts } from "./alerts";

/** Срокове на модела в търговски дни. 1 = сделка за деня. */
export type Horizon = 1 | 5 | 20;
const HORIZONS: Horizon[] = [1, 5, 20];
/** Дългосрочни срокове: 2, 3, 5 месеца, 1 и 2 години. 1 месец е 20-дневният модел. Тук няма обучение, само сила спрямо останалите. */
export const LONG_HOLDS = [42, 63, 105, 252, 504] as const;
/** Колко трябва шансът да се различава от обичайното, за да е „силен“ сигнал. */
const STRONG = 0.04;
const VERSION = 4;
const FIRST_TEST = dayOf(Date.parse("2019-06-01") / 1000);
/** Груба цена на една сделка (спред + комисиона), отиване и връщане. Без лихви (swap). */
export const COST: Record<AssetClass, number> = { stock: 0.001, crypto: 0.003, forex: 0.0003, commodity: 0.0008, index: 0.0005 };
/** [обща, собствена] сила на ограничението. Избрани само върху 2020–2024 г., после проверени веднъж върху 2024–2026 г. */
// При 1 ден не е настройвано нищо: взета е най-силната стойност от таблицата, за да не нагаждаме към теста.
const PARAMS: Record<AssetClass, Record<Horizon, [number, number]>> = {
  stock: { 1: [3000, 3000], 5: [3000, 3000], 20: [3000, 3000] },
  crypto: { 1: [3000, 3000], 5: [30, 300], 20: [3000, 3000] },
  forex: { 1: [3000, 3000], 5: [300, 1000], 20: [300, 1000] },
  commodity: { 1: [3000, 3000], 5: [300, 1000], 20: [3000, 3000] },
  index: { 1: [3000, 3000], 5: [300, 1000], 20: [300, 1000] },
};

export interface Quality {
  n: number; acc: number; exp: number; edge: number; lo: number; hi: number; months: number; goodMonths: number;
  net: number; pf: number; worst: string | null; worstEdge: number;
}
export interface ClassQuality { cls: AssetClass; horizon: Horizon; strong: Quality | null; all: Quality | null; filtered: Quality | null; proven: boolean }
/** Най-силните акции над 200-дневната средна, задържани H дни, спрямо всички акции. Само днешните фирми, затова е завишено. */
export interface LongQuality { hold: number; starts: number; top: number; avg: number; better: number }
export interface StrengthQuality { cls: AssetClass; months: number; top: number; avg: number; bottom: number; t: number; better: number; supported: boolean }
export interface AssetModel {
  p: number; base: number; diff: number; strong: boolean; reliable: boolean; n: number;
  acc: number | null; exp: number | null; lo: number | null; hi: number | null; pf: number | null;
  why: { name: string; push: number }[];
}
export interface BrainRow {
  symbol: string; name: string; cls: AssetClass; currency: string; price: number; d1: number; m1: number; y1: number;
  rank: number; momentum: number; above200: boolean; adx: number; trend: boolean; calm: boolean; weekly: number;
  earnings: string | null; day1: AssetModel; m5: AssetModel; m20: AssetModel;
}
export interface Brain {
  version: number; at: number; day: number; vix: number; rows: BrainRow[]; quality: ClassQuality[];
  strength: StrengthQuality[]; long: LongQuality[]; missing: string[]; shortHistory: string[];
}

interface Pick { o: Prepared; r: Learned }

function measure(g: Pick[], H: number, min: number, filter: boolean): Quality | null {
  const mon = new Map<string, [number, number]>();
  let n = 0, hit = 0, exp = 0, ret = 0, pos = 0, neg = 0;
  for (const { o, r } of g) {
    const P = r.preds.filter((p) => p.i + H < o.close.length);
    if (P.length < 60) continue;
    const f = (i: number) => fwd(o, i, H);
    const up = P.filter((p) => f(p.i) > 0).length / P.length;
    for (const p of P) {
      const d = p.p - p.base, s = Math.sign(d);
      if (!s || Math.abs(d) < min) continue;
      if (filter) {
        const q = regimeOk(o, p.i, s);
        if (!q.trend || !q.calm || !q.weekly) continue;
      }
      const x = f(p.i), h = x * s > 0 ? 1 : 0, e = s > 0 ? up : 1 - up, net = s * x - COST[o.cls];
      n++; hit += h; exp += e; ret += net;
      if (net > 0) pos += net; else neg -= net;
      const k = new Date(o.day[p.i] * 864e5).toISOString().slice(0, 7), m = mon.get(k) || [0, 0];
      m[0] += h - e; m[1]++;
      mon.set(k, m);
    }
  }
  if (n < 30) return null;
  const edge = (hit - exp) / n, ms = [...mon.entries()];
  // Съседните дни и активи се движат заедно, затова несигурността се смята по месеци, а не по отделни сигнали
  const se = Math.sqrt((ms.length / Math.max(ms.length - 1, 1)) * ms.reduce((a, [, m]) => a + (m[0] - edge * m[1]) ** 2, 0)) / n;
  const worst = ms.filter(([, m]) => m[1] >= 20).sort((a, b) => a[1][0] - b[1][0])[0];
  return {
    n, acc: hit / n, exp: exp / n, edge, lo: edge - 2.58 * se, hi: edge + 2.58 * se, months: ms.length,
    goodMonths: ms.filter(([, m]) => m[0] > 0).length, net: ret / n, pf: neg ? pos / neg : 99,
    worst: worst?.[0] ?? null, worstEdge: worst ? worst[1][0] / worst[1][1] : 0,
  };
}

function assetModel({ o, r }: Pick, H: number, proven: boolean): AssetModel {
  const last = o.x[o.x.length - 1], p = last ? predict(r.w, last) : r.base, diff = last ? p - r.base : 0;
  const P = r.preds.filter((q) => q.i + H < o.close.length && q.p !== q.base);
  let acc: number | null = null, exp: number | null = null, lo: number | null = null, hi: number | null = null, pf: number | null = null;
  if (P.length >= 250) {
    const f = (i: number) => fwd(o, i, H), up = P.filter((q) => f(q.i) > 0).length / P.length;
    let h = 0, e = 0, a = 0, b = 0;
    for (const q of P) {
      const s = Math.sign(q.p - q.base), x = s * f(q.i), net = x - COST[o.cls];
      h += x > 0 ? 1 : 0; e += s > 0 ? up : 1 - up;
      if (net > 0) a += net; else b -= net;
    }
    acc = h / P.length; exp = e / P.length; pf = b ? a / b : null;
    // 95% интервал (Wilson). Дните се припокриват, затова истинският брой проверки е n / H
    const n = P.length / H, z = 1.96, d = 1 + (z * z) / n, c = acc + (z * z) / (2 * n);
    const w = z * Math.sqrt((acc * (1 - acc)) / n + (z * z) / (4 * n * n));
    lo = (c - w) / d; hi = (c + w) / d;
  }
  const strong = Math.abs(diff) >= STRONG;
  const why = last ? FEATURES.map((name, k) => ({ name, push: r.w[k] * last[k] })).sort((a, b) => Math.abs(b.push) - Math.abs(a.push)).slice(0, 4) : [];
  return { p, base: r.base, diff, strong, reliable: strong && proven && acc !== null && exp !== null && acc >= exp, n: P.length, acc, exp, lo, hi, pf, why };
}

function strengthQuality(g: Prepared[], cls: AssetClass): StrengthQuality | null {
  if (g.length < 10) return null;
  const maps = g.map((o) => new Map(Array.from(o.day, (d, i) => [d, i] as [number, number])));
  const ref = maps.reduce((a, b) => (b.size > a.size ? b : a));
  const T: number[] = [], A: number[] = [], B: number[] = [];
  const av2 = (z: [number, number][]) => z.reduce((p, q) => p + q[1], 0) / z.length;
  [...ref.keys()].filter((_, i) => i % 21 === 0).forEach((d) => {
    const x: [number, number][] = [];
    g.forEach((o, k) => {
      const i = maps[k].get(d);
      if (i !== undefined && o.x[i] && i + 21 < o.close.length) x.push([o.rank[i], o.close[i + 21] / o.close[i] - 1]);
    });
    const top = x.filter((z) => z[0] >= 0.8), low = x.filter((z) => z[0] <= 0.2);
    if (x.length < 10 || !top.length || !low.length) return;
    T.push(av2(top)); A.push(av2(x)); B.push(av2(low));
  });
  if (T.length < 24) return null;
  const av = (z: number[]) => z.reduce((p, q) => p + q, 0) / z.length;
  const df = T.map((v, i) => v - A[i]), m = av(df);
  const t = m / (Math.sqrt(df.reduce((p, q) => p + (q - m) ** 2, 0) / (df.length - 1)) / Math.sqrt(df.length));
  // Никъде не е доказана: при Forex лихвите не са в сметката, а при акциите ползата изчезва, щом добавим изпадналите фирми (lib/strategy.ts).
  return { cls, months: T.length, top: av(T), avg: av(A), bottom: av(B), t, better: df.filter((v) => v > 0).length / df.length, supported: false };
}

function longQuality(g: Prepared[], hold: number): LongQuality | null {
  const maps = g.map((o) => new Map(Array.from(o.day, (d, i) => [d, i] as [number, number])));
  const ref = maps.reduce((a, b) => (b.size > a.size ? b : a)), T: number[] = [], A: number[] = [];
  const av = (z: number[]) => z.reduce((p, q) => p + q, 0) / z.length;
  [...ref.keys()].filter((_, i) => i % 21 === 0).forEach((d) => {
    const x: [number, number, boolean][] = [];
    g.forEach((o, k) => {
      const i = maps[k].get(d);
      if (i === undefined || !o.x[i] || i + hold >= o.close.length) return;
      let s = 0; for (let j = i - 199; j <= i; j++) s += o.close[j];
      x.push([o.rank[i], o.close[i + hold] / o.close[i] - 1, o.close[i] > s / 200]);
    });
    const top = x.filter((z) => z[2]).sort((a, b) => b[0] - a[0]).slice(0, 5);
    if (x.length < 20 || top.length < 5) return;
    T.push(av(top.map((z) => z[1]))); A.push(av(x.map((z) => z[1])));
  });
  if (T.length < 12) return null;
  return { hold, starts: T.length, top: av(T), avg: av(A), better: T.filter((v, i) => v > A[i]).length / T.length };
}

const breathe = () => new Promise<void>((r) => setTimeout(r, 15));

async function build(): Promise<Brain> {
  const series: (Series & { name: string; currency: string })[] = [], missing: string[] = [];
  let k = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (k < UNIVERSE.length) {
      const u = UNIVERSE[k++];
      try {
        const h = await fetchYahooHistory(u.symbol, "10y");
        series.push({ symbol: u.symbol, cls: u.cls, name: u.name, currency: u.cls === "forex" ? "" : h.currency, candles: h.candles });
      } catch { missing.push(u.symbol); }
    }
  }));
  if (series.length < UNIVERSE.length * 0.6) throw new Error("Yahoo върна твърде малко активи");
  series.sort((a, b) => a.symbol.localeCompare(b.symbol)); // еднакъв ред = еднакъв резултат
  const vix = (await fetchYahooHistory("^VIX", "10y")).candles;
  const prep = prepare(series, vix), today = dayOf(Date.now() / 1000), bySym = new Map(series.map((s) => [s.symbol, s]));
  const quality: ClassQuality[] = [], strength: StrengthQuality[] = [], rows: BrainRow[] = [], stocks = prep.filter((o) => o.cls === "stock");
  const long = [20, ...LONG_HOLDS].map((h) => longQuality(stocks, h)).filter((q): q is LongQuality => !!q);
  for (const cls of Object.keys(CLASS_LABEL) as AssetClass[]) {
    const g = prep.filter((o) => o.cls === cls);
    if (!g.length) continue;
    const s = strengthQuality(g, cls);
    if (s) strength.push(s);
    const models = {} as Record<Horizon, AssetModel[]>;
    for (const H of HORIZONS) {
      const [pooled, own] = PARAMS[cls][H], pr: Params = { horizon: H, pooled, own, refit: 120 };
      const res = await learn(g, pr, FIRST_TEST, today, breathe), pk = g.map((o, i) => ({ o, r: res[i] }));
      const strong = measure(pk, H, STRONG, false);
      const proven = !!strong && strong.lo > 0 && strong.n >= 300 && strong.months >= 24 && strong.net > 0;
      quality.push({ cls, horizon: H, strong, all: measure(pk, H, 0, false), filtered: measure(pk, H, STRONG, true), proven });
      models[H] = pk.map((p) => assetModel(p, H, proven));
      await breathe();
    }
    g.forEach((o, i) => {
      const src = bySym.get(o.symbol)!, c = src.candles, n = c.length;
      const at = (b: number) => c[n - 1].c / c[Math.max(0, n - 1 - b)].c - 1;
      const crypto = cls === "crypto", l = o.x.length - 1, q = regimeOk(o, l, o.weekly[l]);
      rows.push({
        symbol: o.symbol, name: src.name, cls, currency: src.currency, price: c[n - 1].c, d1: at(1), m1: at(crypto ? 30 : 21), y1: at(crypto ? 365 : 252),
        rank: o.rank[l], momentum: Number.isFinite(o.mom[l]) ? Math.exp(o.mom[l]) - 1 : 0,
        above200: c[n - 1].c > c.slice(-200).reduce((a, x) => a + x.c, 0) / Math.min(200, n),
        adx: o.adx[l], trend: q.trend, calm: q.calm, weekly: o.weekly[l], earnings: null, day1: models[1][i], m5: models[5][i], m20: models[20][i],
      });
    });
  }
  // Преди отчет не даваме краткосрочен сигнал за акция
  for (const r of rows.filter((x) => x.cls === "stock" && (x.m5.strong || x.day1.strong || x.rank >= 0.94))) {
    r.earnings = await earningsDate(r.symbol).catch(() => null);
    if (r.earnings && (Date.parse(r.earnings) - Date.now()) / 864e5 < 7) r.m5.reliable = r.day1.reliable = false;
  }
  const ready = new Set(prep.map((o) => o.symbol));
  const brain: Brain = {
    version: VERSION, at: Date.now(), day: today, vix: vix[vix.length - 1].c, rows, quality, strength, long, missing,
    shortHistory: series.filter((s) => !ready.has(s.symbol)).map((s) => s.symbol),
  };
  await writeStore("brain.json", brain);
  await updateJournal(brain, new Map(series.map((s) => [s.symbol, s.candles as Candle[]])));
  return brain;
}

// Един общ екземпляр за целия сървър
interface State { brain: Brain | null; job: Promise<Brain> | null; error: string | null; loop: boolean; tried: number }
const g = globalThis as unknown as { __aurum?: State };
const S: State = (g.__aurum ??= { brain: null, job: null, error: null, loop: false, tried: 0 });
const MAX_AGE = 6 * 3600_000;

function refresh(): Promise<Brain> {
  if (S.job) return S.job;
  S.tried = Date.now();
  S.job = build()
    .then((b) => { S.brain = b; S.error = null; return b; })
    .catch((e) => { S.error = (e as Error).message; console.error("[aurum] model:", e); throw e; })
    .finally(() => { S.job = null; });
  return S.job;
}

/** Връща последния готов модел веднага. Ако е стар, го обновява на заден план. */
export async function getBrain(): Promise<{ brain: Brain | null; building: boolean; error: string | null }> {
  if (!S.brain) {
    const b = await readStore<Brain>("brain.json");
    if (b?.version === VERSION) S.brain = b;
  }
  const stale = !S.brain || Date.now() - S.brain.at > MAX_AGE;
  if (stale && !S.job && Date.now() - S.tried > 5 * 60_000) refresh().catch(() => {});
  return { brain: S.brain, building: !!S.job, error: S.error };
}

export function startLoop() {
  if (S.loop) return;
  S.loop = true;
  const tick = () => void getBrain().catch((e) => console.error("[aurum]", e));
  setTimeout(tick, 4000);
  setInterval(tick, 30 * 60_000);
  // Известия: стоп, цел, отчет, нов надежден сигнал
  const watch = () => void checkAlerts(S.brain).catch((e) => console.error("[aurum] alerts:", (e as Error).message));
  setTimeout(watch, 20_000);
  setInterval(watch, 5 * 60_000);
}
