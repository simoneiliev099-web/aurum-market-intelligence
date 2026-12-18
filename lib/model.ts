import { atr, Candle, ema, macd, rsi, sma } from "./indicators";
import { AssetClass } from "./universe";

/**
 * Модел, който се учи за всеки актив поотделно.
 * 1) Обща логистична регресия за целия клас (акции, крипто…).
 * 2) Собствени тежести за всеки актив, „дърпани“ към общите, защото един актив сам има малко данни.
 * Проверява се само напред във времето: учи се до дата D, познава след D. Нищо от бъдещето не влиза в обучението.
 */
export const FEATURES = [
  "RSI", "Stochastic", "CCI", "Bollinger", "MACD", "EMA 9/21", "Цена спрямо SMA 50", "SMA 50/200", "ADX посока", "Движение 1 седмица",
  "Движение 1 месец", "Движение 3 месеца", "Моментум 12 месеца", "Волатилност", "Натиск на обема", "Относителна сила", "VIX", "VIX × седмица", "Разстояние до върха",
] as const;
const P = FEATURES.length + 1; // + свободен член
const WARM = 260;

export interface Series { symbol: string; cls: AssetClass; candles: Candle[] }
export interface Prepared {
  symbol: string; cls: AssetClass; day: Int32Array; open: Float64Array; close: Float64Array;
  x: (Float64Array | null)[]; adx: Float64Array; weekly: Int8Array; vix: Float64Array; mom: Float64Array; rank: Float64Array;
}

/**
 * Резултат след сигнала от ден i. H = 1 е сделка за деня: купува при отварянето на следващия ден и продава при затварянето му.
 * По-дълги срокове: от затварянето в ден i до затварянето H дни по-късно.
 */
export const fwd = (o: { open: Float64Array; close: Float64Array }, i: number, H: number) =>
  H === 1 ? o.close[i + 1] / o.open[i + 1] - 1 : o.close[i + H] / o.close[i] - 1;

const clamp = (v: number, m = 4) => (Number.isFinite(v) ? Math.max(-m, Math.min(m, v)) : 0);
export const dayOf = (t: number) => Math.floor(t / 86400);

function adxSeries(c: Candle[], n = 14) {
  const out = new Float64Array(c.length), dir = new Float64Array(c.length);
  let tr = 0, p = 0, m = 0, v = 0, k = 0;
  for (let i = 1; i < c.length; i++) {
    const up = c[i].h - c[i - 1].h, dn = c[i - 1].l - c[i].l;
    const pd = up > dn && up > 0 ? up : 0, md = dn > up && dn > 0 ? dn : 0;
    const t = Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c));
    if (i <= n) { tr += t; p += pd; m += md; if (i < n) continue; } else { tr += t - tr / n; p += pd - p / n; m += md - m / n; }
    const dx = p + m > 0 ? (100 * Math.abs(p - m)) / (p + m) : 0;
    k++;
    v = k <= n ? v + (dx - v) / k : (v * (n - 1) + dx) / n;
    out[i] = v; dir[i] = Math.sign(p - m);
  }
  return { out, dir };
}

function rollStd(r: Float64Array, n: number) {
  const out = new Float64Array(r.length);
  let s = 0, q = 0;
  for (let i = 0; i < r.length; i++) {
    s += r[i]; q += r[i] * r[i];
    if (i >= n) { s -= r[i - n]; q -= r[i - n] * r[i - n]; }
    if (i >= n) out[i] = Math.sqrt(Math.max(q / n - (s / n) ** 2, 1e-12));
  }
  return out;
}

/** Изчислява признаците. Всеки ден ползва само данни до същия ден. VIX е от предходния ден. */
export function prepare(all: Series[], vixCandles: Candle[]): Prepared[] {
  const vd = vixCandles.map((c) => dayOf(c.t)), vc = vixCandles.map((c) => c.c);
  const out = all.filter((s) => s.candles.length > WARM + 60).map((s): Prepared => {
    const c = s.candles, n = c.length, cl = c.map((x) => x.c);
    const r = new Float64Array(n);
    for (let i = 1; i < n; i++) r[i] = Math.log(cl[i] / cl[i - 1]);
    const r14 = rsi(cl, 14), mh = macd(cl).hist, e9 = ema(cl, 9), e21 = ema(cl, 21), s20 = sma(cl, 20), s50 = sma(cl, 50), s200 = sma(cl, 200), at = atr(c, 14);
    const sd20 = rollStd(r, 20), sd120 = rollStd(r, 120), A = adxSeries(c);
    const tp = c.map((x) => (x.h + x.l + x.c) / 3), tS = sma(tp, 20);
    const day = Int32Array.from(c, (x) => dayOf(x.t)), vix = new Float64Array(n).fill(20), weekly = new Int8Array(n), mom = new Float64Array(n).fill(NaN);
    const x: (Float64Array | null)[] = new Array(n).fill(null);
    let vi = 0;
    for (let i = 0; i < n; i++) {
      while (vi < vd.length && vd[vi] < day[i]) vi++;
      if (vi > 0) vix[i] = vc[vi - 1];
      if (i < WARM || !at[i]) continue;
      const a = at[i] as number, a50 = s50[i] as number, p50 = s50[i - 10] as number;
      weekly[i] = cl[i] > a50 && a50 > p50 ? 1 : cl[i] < a50 && a50 < p50 ? -1 : 0; // 10-седмична средна и наклонът ѝ
      let hi = -Infinity, lo = Infinity, h252 = -Infinity, sq = 0, md = 0, sv = 0, tv = 0;
      for (let j = i - 13; j <= i; j++) { if (c[j].h > hi) hi = c[j].h; if (c[j].l < lo) lo = c[j].l; }
      for (let j = i - 251; j <= i; j++) if (cl[j] > h252) h252 = cl[j];
      for (let j = i - 19; j <= i; j++) {
        sq += (cl[j] - (s20[i] as number)) ** 2; md += Math.abs(tp[j] - (tS[i] as number));
        sv += Math.sign(r[j]) * (c[j].v || 0); tv += c[j].v || 0;
      }
      const sd = Math.sqrt(sq / 20) || 1e-9, v = Math.max(sd120[i], 1e-6);
      const ret = (k: number) => Math.log(cl[i] / cl[i - k]) / (v * Math.sqrt(k));
      mom[i] = Math.log(cl[i - 21] / cl[i - 252]);
      const z5 = clamp(ret(5)), vx = clamp((vix[i] - 20) / 8);
      x[i] = Float64Array.of(
        ((r14[i] as number) - 50) / 15, hi > lo ? ((cl[i] - lo) / (hi - lo) - 0.5) * 3 : 0, clamp((tp[i] - (tS[i] as number)) / (1.5 * (md / 20 || 1e-9))),
        clamp((cl[i] - (s20[i] as number)) / sd), clamp((2 * (mh[i] ?? 0)) / a), clamp(((e9[i] as number) - (e21[i] as number)) / a), clamp((cl[i] - a50) / (3 * a)),
        clamp(((a50 / (s200[i] as number) - 1) / (v * 16)) * 1.5), (A.dir[i] * A.out[i]) / 25, z5, clamp(ret(21)), clamp(ret(63)), clamp(mom[i] / (v * Math.sqrt(231))),
        clamp(2 * Math.log(sd20[i] / v)), tv > 0 ? (2 * sv) / tv : 0, 0, vx, clamp(vx * z5), clamp((cl[i] / h252 - 1) / (v * 10)),
      );
    }
    return { symbol: s.symbol, cls: s.cls, day, open: Float64Array.from(c, (q) => q.o), close: Float64Array.from(cl), x, adx: A.out, weekly, vix, mom, rank: new Float64Array(n).fill(0.5) };
  });
  // Счупена цена не бива да разваля обучението на цялата група
  for (const o of out) o.x.forEach((v, i) => { if (v && !v.every(Number.isFinite)) o.x[i] = null; });
  // Относителна сила: място по моментум 12-1 месеца сред своя клас в същия ден
  for (const cls of new Set(out.map((o) => o.cls))) {
    const g = out.filter((o) => o.cls === cls), by = new Map<number, number[]>();
    for (const o of g) for (let i = WARM; i < o.day.length; i++) if (Number.isFinite(o.mom[i])) { const b = by.get(o.day[i]); if (b) b.push(o.mom[i]); else by.set(o.day[i], [o.mom[i]]); }
    for (const b of by.values()) b.sort((p, q) => p - q);
    for (const o of g) for (let i = WARM; i < o.day.length; i++) {
      const b = by.get(o.day[i]);
      if (!b || b.length < 5 || !o.x[i]) continue;
      let lo = 0, hi = b.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (b[m] < o.mom[i]) lo = m + 1; else hi = m; }
      o.rank[i] = lo / (b.length - 1);
      o.x[i]![15] = (o.rank[i] - 0.5) * 3;
    }
  }
  return out;
}

function solve(H: Float64Array, g: Float64Array): Float64Array {
  const L = new Float64Array(P * P), y = new Float64Array(P), w = new Float64Array(P);
  for (let i = 0; i < P; i++) for (let j = 0; j <= i; j++) {
    let s = H[i * P + j];
    for (let k = 0; k < j; k++) s -= L[i * P + k] * L[j * P + k];
    L[i * P + j] = i === j ? Math.sqrt(Math.max(s, 1e-9)) : s / L[j * P + j];
  }
  for (let i = 0; i < P; i++) { let s = g[i]; for (let k = 0; k < i; k++) s -= L[i * P + k] * y[k]; y[i] = s / L[i * P + i]; }
  for (let i = P - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < P; k++) s -= L[k * P + i] * w[k]; w[i] = s / L[i * P + i]; }
  return w;
}

interface Row { x: Float64Array; y: number }

/** Логистична регресия с наказание за отдалечаване от w0. scale = 1/хоризонт, защото съседните дни се припокриват. */
function fit(rows: Row[], w0: Float64Array, lambda: number, lambda0: number, scale: number): Float64Array {
  let w = Float64Array.from(w0);
  for (let it = 0; it < 4; it++) {
    const H = new Float64Array(P * P), g = new Float64Array(P);
    for (const { x, y } of rows) {
      let z = w[P - 1];
      for (let k = 0; k < P - 1; k++) z += w[k] * x[k];
      const p = 1 / (1 + Math.exp(-z)), e = (y - p) * scale, q = p * (1 - p) * scale;
      for (let a = 0; a < P; a++) {
        const xa = a === P - 1 ? 1 : x[a], qa = q * xa;
        g[a] += e * xa;
        for (let b = 0; b <= a; b++) H[a * P + b] += qa * (b === P - 1 ? 1 : x[b]);
      }
    }
    for (let a = 0; a < P; a++) { const l = a === P - 1 ? lambda0 : lambda; H[a * P + a] += l; g[a] -= l * (w[a] - w0[a]); }
    const d = solve(H, g);
    w = w.map((v, k) => v + d[k]);
  }
  return w;
}

export interface Params { horizon: number; pooled: number; own: number; refit: number }
export const predict = (w: Float64Array | number[], x: Float64Array) => {
  let z = w[P - 1];
  for (let k = 0; k < P - 1; k++) z += w[k] * x[k];
  return 1 / (1 + Math.exp(-z));
};

export interface Pred { i: number; p: number; base: number }
export interface Learned { symbol: string; preds: Pred[]; w: Float64Array; base: number }

/** Обучение и проверка напред във времето за една група активи. */
export async function learn(group: Prepared[], pr: Params, firstTestDay: number, lastDay: number, pause?: () => Promise<void>): Promise<Learned[]> {
  const H = pr.horizon, zero = new Float64Array(P);
  const res = group.map((o): Learned => ({ symbol: o.symbol, preds: [], w: zero, base: 0.5 }));
  for (let from = firstTestDay; ; from += pr.refit) {
    const final = from > lastDay, cut = final ? Infinity : from; // последният цикъл учи от всичко и дава днешната прогноза
    const own = group.map((o) => {
      const rows: Row[] = [];
      for (let i = WARM; i + H < o.close.length; i++) {
        if (o.day[i + H] >= cut) break;
        const f = fwd(o, i, H);
        if (o.x[i] && f !== 0 && Number.isFinite(f)) rows.push({ x: o.x[i]!, y: f > 0 ? 1 : 0 });
      }
      return rows;
    });
    const W = fit(own.flatMap((r) => r.filter((_, k) => k % 2 === 0)), zero, pr.pooled, 0.01, 2 / H);
    group.forEach((o, gi) => {
      if (own[gi].length < 200) return;
      const w = fit(own[gi], W, pr.own, 2, 1 / H), base = own[gi].reduce((a, r) => a + r.y, 0) / own[gi].length;
      if (final) { res[gi].w = w; res[gi].base = base; return; }
      for (let i = WARM; i < o.day.length; i++) if (o.x[i] && o.day[i] >= from && o.day[i] < from + pr.refit && o.day[i] <= lastDay) res[gi].preds.push({ i, p: predict(w, o.x[i]!), base });
    });
    if (pause) await pause();
    if (final) break;
  }
  return res;
}

/** Филтър: ясен тренд (ADX), без паника (VIX) и съгласие със седмичната посока. */
export function regimeOk(o: Prepared, i: number, dir: number) {
  return { trend: o.adx[i] >= 20, calm: o.vix[i] < 30, weekly: o.weekly[i] === dir };
}
