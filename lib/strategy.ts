import { fetchYahooHistory, getText } from "./market";
import { momentum, monthEnds, Panel, Run, simulate, Stats, stats, TOP } from "./strategyCore";
import { readStore, writeStore } from "./store";
import { UNIVERSE } from "./universe";

const VERSION = 1;
const START = "2005-01-03";
const MEMBERS = "https://raw.githubusercontent.com/fja05680/sp500/master/S%26P%20500%20Historical%20Components%20%26%20Changes%20(Updated).csv";

/** Смяна на символа: същата фирма, ново име на борсата. Yahoo пази историята само под новото. */
const RENAMED: Record<string, string> = {
  FB: "META", ANTM: "ELV", WLP: "ELV", CBG: "CBRE", PCLN: "BKNG", COH: "TPR", KORS: "CPRI", UTX: "RTX", BBT: "TFC", HCP: "DOC", PEAK: "DOC",
  WLTW: "WTW", JEC: "J", ABC: "COR", PKI: "RVTY", RE: "EG", BLL: "BALL", CTL: "LUMN", TMK: "GL", HRS: "LHX", GPS: "GAP", LB: "BBWI", LTD: "BBWI",
  ADS: "BFH", FBHS: "FBIN", NLOK: "GEN", SYMC: "GEN", WYND: "TNL", FLT: "CPAY", CDAY: "DAY", ARNC: "HWM", ACE: "CB", MHP: "SPGI", MHFI: "SPGI",
  KFT: "MDLZ", NU: "ES", MYL: "VTRS", IR: "TT", DISCA: "WBD", PX: "LIN", LUK: "JEF", HCN: "WELL", DPS: "KDP", CBS: "PSKY", VIAC: "PSKY", PARA: "PSKY",
};

export interface Line { key: string; name: string; note: string; stats: Stats; first: Stats; second: Stats; years: Record<number, number>; turnover: number; points: number[] }
export interface Strategy {
  version: number; at: number; from: string; to: string; split: string; days: number[]; lines: Line[];
  coverage: { year: number; share: number }[]; members: number; found: number; missing: string[]; membersTo: string;
  beatMonths: { spy: number; equal: number; n: number }; tEqual: number;
  now: { day: number; list: { symbol: string; name: string; momentum: number }[] };
}

const dayNum = (s: string) => Math.floor(Date.parse(s) / 864e5);
const yahoo = (s: string) => s.replace(".", "-");

async function memberList(): Promise<{ day: number; list: string[] }[]> {
  let raw = await getText(MEMBERS, 40_000).catch(() => null);
  if (raw && raw.startsWith("date,tickers")) await writeStore("sp500.json", raw);
  else raw = await readStore<string>("sp500.json");
  if (!raw) throw new Error("Списъкът на S&P 500 не се зареди");
  return raw.trim().split(/\r?\n/).slice(1).map((l) => ({ day: dayNum(l.slice(0, 10)), list: l.slice(11).replace(/"/g, "").split(",") }));
}

async function build(): Promise<Strategy> {
  const hist = await memberList(), from = dayNum(START);
  const at = (d: number) => { let k = 0; while (k + 1 < hist.length && hist[k + 1].day <= d) k++; return hist[k].list; };
  const spyH = (await fetchYahooHistory("SPY", "25y")).candles, days = spyH.map((c) => Math.floor(c.t / 86400));
  // Днешният ден още тече: смятаме само с приключили дни
  if (days[days.length - 1] >= Math.floor(Date.now() / 864e5)) days.pop();
  const idx = new Map(days.map((d, i) => [d, i])), start = days.findIndex((d) => d >= from);
  const every = new Set(hist.filter((h, i) => h.day >= from || hist[i + 1]?.day > from).flatMap((h) => h.list));
  const app = UNIVERSE.filter((u) => u.cls === "stock" && !u.symbol.includes(".")).map((u) => u.symbol);
  const queue = [...new Set([...[...every].map((s) => yahoo(RENAMED[s] || s)), ...app])];
  const close = new Map<string, Float64Array>();
  close.set("SPY", Float64Array.from(days, (_, i) => spyH[i].c));
  let k = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (k < queue.length) {
      const s = queue[k++];
      for (let t = 0; t < 2; t++) {
        try {
          const c = (await fetchYahooHistory(s, "25y")).candles, a = new Float64Array(days.length).fill(NaN);
          for (const x of c) { const i = idx.get(Math.floor(x.t / 86400)); if (i !== undefined) a[i] = x.c; }
          close.set(s, a);
          break;
        } catch (e) {
          if (/^(404|400)|Няма данни|Твърде малко/.test((e as Error).message)) break;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    }
  }));
  const found = [...every].filter((s) => close.has(yahoo(RENAMED[s] || s)));
  if (found.length < every.size * 0.4) throw new Error(`Yahoo върна само ${found.length} от ${every.size} фирми`);

  const P: Panel = { days, close };
  const tick = (l: string[]) => [...new Set(l.map((s) => yahoo(RENAMED[s] || s)))];
  const pit = (i: number) => tick(at(days[i])), today = tick(hist[hist.length - 1].list);
  const breathe = () => new Promise<void>((r) => setTimeout(r, 15));
  const n = days.length, half = days.findIndex((d) => d >= dayNum("2016-01-01")) - start;
  const spy: Run = simulate(P, () => ["SPY"], "3", 1, start, 0);
  // SPY: купуваме и държим, без такси
  const s0 = close.get("SPY")!;
  spy.equity = Array.from({ length: n - start }, (_, i) => s0[start + i] / s0[start]);
  const D = days.slice(start);
  const runs: [string, string, string, Run][] = [
    ["fair", "10-те най-силни (честно)", "Само фирми, които тогава са били в S&P 500. Сила за 12 месеца без последния.", simulate(P, pit, "12-1", TOP, start)],
    ["fair3", "10-те най-силни за 3 месеца", "Същото, но силата е само за последните 3 месеца.", simulate(P, pit, "3", TOP, start)],
    ["equal", "Всички с равни части", "Всички намерени фирми от S&P 500 за съответната дата. Има същата липса на данни, затова е най-честното сравнение.", simulate(P, pit, "12-1", 0, start)],
    ["spy", "S&P 500 (SPY)", "Купуваш фонда и не правиш нищо.", spy],
    ["biased", "С днешния списък (нечестно)", "Избира от днешните членове на S&P 500, сякаш ги е знаел още тогава.", simulate(P, () => today, "12-1", TOP, start)],
    ["app", "Със списъка на AURUM (нечестно)", "Избира от известните днес фирми в сайта.", simulate(P, () => app, "12-1", TOP, start)],
  ];
  await breathe();
  const me = monthEnds(D), m = (r: Run) => me.slice(1).map((i, j) => r.equity[i] / r.equity[me[j]] - 1);
  const mf = m(runs[0][3]), mq = m(runs[2][3]), ms = m(spy), df = mf.map((v, i) => v - mq[i]), av = df.reduce((a, b) => a + b, 0) / df.length;
  const sd = Math.sqrt(df.reduce((a, b) => a + (b - av) ** 2, 0) / (df.length - 1));
  const coverage = new Map<number, [number, number]>();
  for (const i of monthEnds(days).filter((x) => x >= start)) {
    const y = new Date(days[i] * 864e5).getUTCFullYear(), c = coverage.get(y) || [0, 0], l = pit(i);
    c[0] += l.filter((s) => close.get(s) && close.get(s)![i] > 0).length; c[1] += l.length;
    coverage.set(y, c);
  }
  const keep = D.map((_, i) => i).filter((i) => i % 5 === 0 || i === D.length - 1); // графиката е по седмици
  const last = n - 1, name = new Map(UNIVERSE.map((u) => [u.symbol, u.name]));
  const now = pit(last).map((s) => ({ symbol: s, c: close.get(s) })).filter((x) => x.c && x.c[last] > 0)
    .map((x) => ({ symbol: x.symbol, name: name.get(x.symbol) || x.symbol, momentum: momentum(x.c!, last, "12-1") }))
    .filter((x) => Number.isFinite(x.momentum)).sort((a, b) => b.momentum - a.momentum).slice(0, TOP);
  const iso = (d: number) => new Date(d * 864e5).toISOString().slice(0, 10);
  const out: Strategy = {
    version: VERSION, at: Date.now(), from: iso(D[0]), to: iso(D[D.length - 1]), split: iso(D[half]), days: keep.map((i) => D[i]),
    lines: runs.map(([key, nm, note, r]) => ({
      key, name: nm, note, turnover: key === "spy" ? 0 : r.turnover, stats: stats(D, r.equity), first: stats(D, r.equity, 0, half), second: stats(D, r.equity, half),
      years: key === "spy" ? yearsOf(D, r.equity) : r.years, points: keep.map((i) => Math.round(r.equity[i] * 1e4) / 1e4),
    })),
    coverage: [...coverage].map(([year, [a, b]]) => ({ year, share: a / b })), members: every.size, found: found.length,
    missing: [...every].filter((s) => !close.has(yahoo(RENAMED[s] || s))).sort(), membersTo: iso(hist[hist.length - 1].day),
    beatMonths: { spy: mf.filter((v, i) => v > ms[i]).length / mf.length, equal: df.filter((v) => v > 0).length / df.length, n: df.length },
    tEqual: av / (sd / Math.sqrt(df.length)), now: { day: days[last], list: now },
  };
  await writeStore("strategy.json", out);
  return out;
}
const yearsOf = (d: number[], e: number[]) => {
  const out: Record<number, number> = {};
  let s = e[0];
  d.forEach((x, i) => { const y = new Date(x * 864e5).getUTCFullYear(); if (i === d.length - 1 || new Date(d[i + 1] * 864e5).getUTCFullYear() !== y) { out[y] = e[i] / s - 1; s = e[i]; } });
  return out;
};

interface State { val: Strategy | null; job: Promise<void> | null; error: string | null; tried: number }
const g = globalThis as unknown as { __aurumStrategy?: State };
const S: State = (g.__aurumStrategy ??= { val: null, job: null, error: null, tried: 0 });

/** Смята се веднъж седмично. Първия път отнема няколко минути. */
export async function getStrategy() {
  if (!S.val) { const v = await readStore<Strategy>("strategy.json"); if (v?.version === VERSION) S.val = v; }
  if ((!S.val || Date.now() - S.val.at > 7 * 864e5) && !S.job && Date.now() - S.tried > 10 * 60_000) {
    S.tried = Date.now();
    S.job = build().then((v) => { S.val = v; S.error = null; }).catch((e) => { S.error = (e as Error).message; console.error("[aurum] стратегия:", e); }).finally(() => { S.job = null; });
  }
  return { strategy: S.val, building: !!S.job, error: S.error };
}
