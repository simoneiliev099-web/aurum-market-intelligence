/**
 * Тест на цялата стратегия: всеки месец 10-те най-силни акции, с равни части.
 * Чисти сметки, без мрежа, за да могат да се проверят с измислени цени.
 *
 * Правилото е определено предварително и нищо не се настройва по резултата:
 *  - избор по затварянето в последния ден на месеца;
 *  - покупка по затварянето на СЛЕДВАЩИЯ ден;
 *  - 0,1% разход за всяка покупка и всяка продажба.
 */
export interface Panel {
  days: number[]; // дни (от 1970 г.), в които борсата работи
  close: Map<string, Float64Array>; // цена с дивидентите; NaN = няма цена
}
export interface Stats { cagr: number; maxDD: number; sharpe: number; vol: number; total: number; worstYear: number; worstYearName: number }
export interface Run { equity: number[]; stats: Stats; turnover: number; years: Record<number, number>; picks: { day: number; list: string[] }[] }

export const COST = 0.001;
export const TOP = 10;

/** Последният ден от всеки месец (само приключили месеци). */
export function monthEnds(days: number[]): number[] {
  const m = (d: number) => new Date(d * 864e5).toISOString().slice(0, 7);
  const out: number[] = [];
  for (let i = 0; i < days.length - 1; i++) if (m(days[i]) !== m(days[i + 1])) out.push(i);
  return out;
}

/** 12-1: растеж за 12 месеца без последния. 3: растеж за последните 3 месеца. */
export function momentum(c: Float64Array, i: number, kind: "12-1" | "3"): number {
  const [a, b] = kind === "12-1" ? [i - 252, i - 21] : [i - 63, i];
  return a < 0 ? NaN : c[b] / c[a] - 1;
}

export function stats(days: number[], eq: number[], from = 0, to = eq.length - 1): Stats {
  const e = eq.slice(from, to + 1), d = days.slice(from, to + 1), r: number[] = [];
  for (let i = 1; i < e.length; i++) r.push(e[i] / e[i - 1] - 1);
  const av = r.reduce((a, b) => a + b, 0) / r.length, sd = Math.sqrt(r.reduce((a, b) => a + (b - av) ** 2, 0) / (r.length - 1));
  let top = e[0], dd = 0;
  for (const x of e) { top = Math.max(top, x); dd = Math.min(dd, x / top - 1); }
  const y = yearly(d, e), w = Object.entries(y).sort((a, b) => a[1] - b[1])[0];
  return {
    total: e[e.length - 1] / e[0] - 1, cagr: (e[e.length - 1] / e[0]) ** (365.25 / (d[d.length - 1] - d[0])) - 1,
    maxDD: dd, sharpe: sd ? (av / sd) * Math.sqrt(252) : 0, vol: sd * Math.sqrt(252), worstYear: w[1], worstYearName: Number(w[0]),
  };
}

export function yearly(days: number[], eq: number[]): Record<number, number> {
  const out: Record<number, number> = {};
  let start = eq[0];
  for (let i = 0; i < eq.length; i++) {
    const y = new Date(days[i] * 864e5).getUTCFullYear();
    if (i === eq.length - 1 || new Date(days[i + 1] * 864e5).getUTCFullYear() !== y) { out[y] = eq[i] / start - 1; start = eq[i]; }
  }
  return out;
}

/**
 * allowed(day): кои акции са били позволени в този ден. top = 0 значи „всички позволени с равни части“.
 * Ако цената на купена фирма спре, продаваме на последната известна цена и чакаме в брой до края на месеца.
 */
export function simulate(p: Panel, allowed: (i: number) => string[], kind: "12-1" | "3", top: number, start: number, cost = COST): Run {
  const n = p.days.length, eq = new Array<number>(n - start).fill(1), picks: Run["picks"] = [];
  const ends = monthEnds(p.days).filter((i) => i >= start - 1 && i + 1 < n);
  let hold = new Map<string, number>(), cash = 1, value = 1, turn = 0, next = 0; // hold: брой акции
  const last = new Map<string, number>();
  const price = (s: string, i: number) => { const v = p.close.get(s)![i]; if (v > 0) last.set(s, v); return last.get(s)!; };
  for (let i = start; i < n; i++) {
    value = cash;
    for (const [s, q] of hold) value += q * price(s, i);
    if (next < ends.length && ends[next] + 1 === i) {
      const k = ends[next++];
      const list = allowed(k)
        .map((s) => ({ s, c: p.close.get(s) }))
        .filter((x) => x.c && x.c[k] > 0 && x.c[i] > 0)
        .map((x) => ({ s: x.s, m: momentum(x.c!, k, kind) }))
        .filter((x) => Number.isFinite(x.m))
        .sort((a, b) => b.m - a.m || (a.s < b.s ? -1 : 1))
        .slice(0, top || undefined);
      if (list.length) {
        const w = value / list.length, nh = new Map(list.map((x) => [x.s, w / p.close.get(x.s)![i]]));
        let traded = 0;
        for (const s of new Set([...hold.keys(), ...nh.keys()])) traded += Math.abs((nh.get(s) || 0) - (hold.get(s) || 0)) * (p.close.get(s)![i] > 0 ? p.close.get(s)![i] : last.get(s)!);
        const f = 1 - (traded * cost) / value; // разходът намалява всички позиции
        turn += traded / value;
        for (const [s, q] of nh) nh.set(s, q * f);
        hold = nh; cash = 0; value *= f;
        if (top) picks.push({ day: p.days[k], list: list.map((x) => x.s) });
      }
    }
    eq[i - start] = value;
  }
  const d = p.days.slice(start);
  return { equity: eq, stats: stats(d, eq), turnover: turn / ((d[d.length - 1] - d[0]) / 365.25), years: yearly(d, eq), picks };
}
