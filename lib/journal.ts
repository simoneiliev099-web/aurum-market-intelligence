import type { AssetModel, Brain, BrainRow, Horizon } from "./brain";
import { COST, LONG_HOLDS } from "./brain";
import { Candle } from "./indicators";
import { AssetClass } from "./universe";
import { readStore, writeStore } from "./store";
import { updatePaper } from "./paper";
import { dayTrade, sizeFactor, typicalRange } from "./risk";

/** Стоп за сделките за деня: 1,5 пъти обичайния размах в рамките на деня. Избран предварително, не нагаждан към теста. */
export const DAY_STOP = 1.5;

export type Kind = "reliable" | "test" | "strength";
export interface Entry {
  id: string; at: number; kind: Kind; symbol: string; name: string; cls: AssetClass; horizon: number; dir: 1 | -1; chance: number | null;
  signalDay: number; entryDay: number | null; entry: number | null; exitDay: number | null; last: number | null;
  ret: number | null; // след разходи
  bench: number | null; // S&P 500 за същото време
  barsHeld: number; closed: boolean;
  /** Само за сделките за деня: стоп (дял от цената), ударен ли е, VIX при сигнала и колко от обичайната сума влиза. */
  stop?: number; stopped?: boolean; vix?: number; size?: number;
}

const day = (t: number) => Math.floor(t / 86400);
const week = (d: number) => Math.floor((d + 3) / 7); // седмица от понеделник

/**
 * Влизане на ПЪРВАТА цена след сигнала (отварянето на следващия ден), излизане след толкова дни търговия, колкото е срокът.
 * Срок 1 ден: излиза при затварянето на същия ден, без да държи през нощта.
 * Записите не се изтриват и посоката им не се променя, когато сигналът е сгрешил.
 */
function check(e: Entry, c: Candle[] | undefined, spy: Candle[] | undefined) {
  if (e.closed || !c) return;
  const i = c.findIndex((x) => day(x.t) > e.signalDay);
  if (i < 0) return;
  const j = Math.min(i + e.horizon - 1, c.length - 1), today = day(Date.now() / 1000);
  e.entryDay = day(c[i].t);
  e.entry = c[i].o;
  e.last = c[j].c;
  e.barsHeld = j - i + 1;
  e.ret = e.dir * (c[j].c / c[i].o - 1) - COST[e.cls];
  if (e.horizon === 1) {
    const range = typicalRange(c, i - 1), t = dayTrade(c[i], e.dir, DAY_STOP * range, COST[e.cls]);
    e.stop = DAY_STOP * range; e.stopped = t.stopped; e.ret = t.ret; e.last = t.exit; e.size = sizeFactor(range, e.vix ?? 20);
  }
  if (spy && e.cls === "stock") {
    const a = spy.findIndex((x) => day(x.t) >= e.entryDay!), b = spy.findLastIndex((x) => day(x.t) <= day(c[j].t));
    e.bench = a >= 0 && b >= a ? spy[b].c / spy[a].o - 1 : null;
  }
  if (e.barsHeld >= e.horizon && day(c[j].t) < today) {
    e.closed = true;
    e.exitDay = day(c[j].t);
  }
}

export async function updateJournal(b: Brain, candles: Map<string, Candle[]>) {
  const list = (await readStore<Entry[]>("journal.json")) || [];
  const spy = candles.get("SPY");
  for (const e of list) check(e, candles.get(e.symbol), spy);

  const add = (r: BrainRow, kind: Kind, horizon: number, dir: 1 | -1, chance: number | null) => {
    if (list.some((e) => !e.closed && e.symbol === r.symbol && e.horizon === horizon && e.kind === kind)) return;
    list.push({
      id: `${b.day}-${r.symbol}-${horizon}-${kind}`, at: b.at, kind, symbol: r.symbol, name: r.name, cls: r.cls, horizon, dir, chance,
      signalDay: b.day, entryDay: null, entry: null, exitDay: null, last: null, ret: null, bench: null, barsHeld: 0, closed: false,
      ...(horizon === 1 ? { vix: b.vix } : {}),
    });
  };

  const today = (e: Entry) => day(e.at / 1000) === b.day;
  for (const H of [1, 5, 20] as Horizon[]) {
    const m = (r: BrainRow): AssetModel => (H === 1 ? r.day1 : H === 5 ? r.m5 : r.m20), min = H === 1 ? 0.01 : 0.02;
    for (const r of b.rows.filter((x) => m(x).reliable)) add(r, "reliable", H, m(r).diff > 0 ? 1 : -1, m(r).p);
    if (list.some((e) => today(e) && e.horizon === H && e.kind === "test")) continue; // тестовите: веднъж на ден
    b.rows
      .filter((x) => !m(x).reliable && Math.abs(m(x).diff) >= min)
      .sort((x, y) => Math.abs(m(y).diff) - Math.abs(m(x).diff))
      .slice(0, 5)
      .forEach((r) => add(r, "test", H, m(r).diff > 0 ? 1 : -1, m(r).p));
  }
  if (!list.some((e) => e.kind === "strength" && week(day(e.at / 1000)) === week(b.day)))
    b.rows
      .filter((x) => x.cls === "stock" && x.above200)
      .sort((x, y) => y.rank - x.rank)
      .slice(0, 5)
      .forEach((r) => add(r, "strength", 20, 1, null));
  // Дългосрочни: веднъж месечно трите най-силни акции над 200-дневната средна, за всеки срок
  const month = (d: number) => new Date(d * 864e5).toISOString().slice(0, 7);
  if (!list.some((e) => e.kind === "strength" && e.horizon > 20 && month(day(e.at / 1000)) === month(b.day))) {
    const top = b.rows.filter((x) => x.cls === "stock" && x.above200).sort((x, y) => y.rank - x.rank).slice(0, 3);
    for (const H of LONG_HOLDS) top.forEach((r) => add(r, "strength", H, 1, null));
  }
  await writeStore("journal.json", list);
  await updatePaper(list, spy);
}

export async function getJournal() {
  const list = ((await readStore<Entry[]>("journal.json")) || []).sort((a, b) => b.at - a.at);
  const summary = (["reliable", "test", "strength"] as Kind[]).map((kind) => {
    const all = list.filter((e) => e.kind === kind), c = all.filter((e) => e.closed && e.ret !== null);
    const b = c.filter((e) => e.bench !== null && e.dir === 1);
    const avg = (v: number[]) => (v.length ? v.reduce((x, y) => x + y, 0) / v.length : null);
    return { kind, open: all.length - c.length, closed: c.length, right: c.filter((e) => e.ret! > 0).length, avg: avg(c.map((e) => e.ret!)), vsMarket: avg(b.map((e) => e.ret! - e.bench!)) };
  });
  return { entries: list, summary };
}
export type Journal = Awaited<ReturnType<typeof getJournal>>;
