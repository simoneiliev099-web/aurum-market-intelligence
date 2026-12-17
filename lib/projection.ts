import { AssetClass, PRIOR_ANNUAL_DRIFT, tradingDaysPerYear } from "./universe";

/**
 * Monte Carlo прогноза с bootstrap на реалните дневни доходности.
 * - Запазва „дебелите опашки“ на реалното разпределение (сривове, скокове).
 * - Историческият тренд се „свива“ към дългосрочна норма за класа актив,
 *   защото миналият ръст е лош предиктор (иначе Tesla след добра година би „гарантирала“ +200%).
 */
export interface ProjectionInput {
  returns: number[]; // дневни log доходности
  cls: AssetClass;
  horizonDays: number;
  paths?: number;
  shrink?: number; // 0 = само история, 1 = само дългосрочна норма
  seed?: number;
}

export interface Projection {
  days: number[]; // индекси на дните за конуса
  p05: number[];
  p25: number[];
  p50: number[];
  p75: number[];
  p95: number[];
  annualDrift: number;
  annualVol: number;
  /** крайните множители спрямо днес за всеки път (за вероятности) */
  terminal: Float64Array;
  /** множители на всеки път в контролни дни */
  checkpoints: Map<number, Float64Array>;
  /** за всеки път: първият ден, в който множителят е >= target, или -1 */
  firstHit?: Int32Array;
}

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(sorted: Float64Array, q: number) {
  const idx = (sorted.length - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function simulate(input: ProjectionInput, targetMultiple?: number, checkpointDays: number[] = []): Projection {
  const { cls, horizonDays } = input;
  const paths = input.paths ?? 3000;
  const shrink = input.shrink ?? 0.7;
  const tdy = tradingDaysPerYear(cls);
  const hist = input.returns.slice(-Math.min(input.returns.length, tdy * 3));
  const n = hist.length;
  const m = hist.reduce((a, b) => a + b, 0) / Math.max(n, 1);
  const sd = Math.sqrt(hist.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(n - 1, 1));

  const histAnnual = m * tdy;
  const priorLog = Math.log(1 + PRIOR_ANNUAL_DRIFT[cls]);
  const annualDrift = shrink * priorLog + (1 - shrink) * histAnnual;
  const dailyDrift = annualDrift / tdy;
  const demeaned = hist.map((x) => x - m);

  const rand = mulberry32(input.seed ?? 42);
  const step = Math.max(1, Math.floor(horizonDays / 120));
  const days: number[] = [];
  for (let d = 0; d <= horizonDays; d += step) days.push(d);
  if (days[days.length - 1] !== horizonDays) days.push(horizonDays);
  const grid = days.map(() => new Float64Array(paths));
  const cps = new Map<number, Float64Array>();
  checkpointDays.forEach((d) => d <= horizonDays && cps.set(d, new Float64Array(paths)));
  const firstHit = targetMultiple ? new Int32Array(paths).fill(-1) : undefined;
  const terminal = new Float64Array(paths);

  const block = 5; // block bootstrap: запазва кратки серии от поредни дни
  for (let p = 0; p < paths; p++) {
    let logv = 0;
    let gi = 0;
    let d = 0;
    if (days[0] === 0) grid[gi++][p] = 1;
    while (d < horizonDays) {
      const start = n > block ? Math.floor(rand() * (n - block)) : 0;
      for (let k = 0; k < block && d < horizonDays; k++) {
        const r = n ? demeaned[(start + k) % n] : 0;
        logv += r + dailyDrift;
        d++;
        if (gi < days.length && days[gi] === d) grid[gi++][p] = Math.exp(logv);
        const cp = cps.get(d);
        if (cp) cp[p] = Math.exp(logv);
        if (firstHit && firstHit[p] < 0 && logv >= Math.log(targetMultiple!)) firstHit[p] = d;
      }
    }
    terminal[p] = Math.exp(logv);
  }

  const qs = { p05: [] as number[], p25: [] as number[], p50: [] as number[], p75: [] as number[], p95: [] as number[] };
  for (const g of grid) {
    const s = Float64Array.from(g).sort();
    qs.p05.push(quantile(s, 0.05));
    qs.p25.push(quantile(s, 0.25));
    qs.p50.push(quantile(s, 0.5));
    qs.p75.push(quantile(s, 0.75));
    qs.p95.push(quantile(s, 0.95));
  }
  return { days, ...qs, annualDrift: Math.exp(annualDrift) - 1, annualVol: sd * Math.sqrt(tdy), terminal, checkpoints: cps, firstHit };
}

export function probAbove(values: Float64Array, threshold: number) {
  let c = 0;
  for (const v of values) if (v >= threshold) c++;
  return c / values.length;
}

export function medianOf(values: Float64Array) {
  return quantile(Float64Array.from(values).sort(), 0.5);
}

/** Медиана на времето до достигане на целта (само за пътищата, които я достигат) + вероятност да се случи. */
export function hitStats(firstHit: Int32Array) {
  const hits: number[] = [];
  for (const d of firstHit) if (d >= 0) hits.push(d);
  hits.sort((a, b) => a - b);
  return {
    probability: hits.length / firstHit.length,
    medianDays: hits.length ? hits[Math.floor(hits.length / 2)] : null,
    p25Days: hits.length ? hits[Math.floor(hits.length * 0.25)] : null,
  };
}
