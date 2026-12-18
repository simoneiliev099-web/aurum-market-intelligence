import type { Entry, Kind } from "./journal";
import type { Candle } from "./indicators";
import type { AssetClass } from "./universe";
import { readStore, writeStore } from "./store";
import { TRADED } from "./safety";

/**
 * Виртуална сметка: 10 000 € фалшиви пари, които следват сигналите от дневника. Разделена е на две части по 5 000 €.
 * Краткосрочна: само сделки за деня (купува при отварянето, продава при затварянето). Влиза и в рисковите тестови сигнали.
 * Дългосрочна: от 1 месец до 2 години. Само най-сигурните и по-сигурните сигнали. Всеки срок има свой равен дял.
 * Не тегли нищо само: изчислява се от записите в дневника, затова няма как да „поправи“ миналото. Разходите са вътре.
 */
export const START = 10_000;
const FILE = "paper.json";
export const LONG_TERMS = [20, 42, 63, 105, 252, 504];

/** Една „каса“: свои пари, дял на сделка, най-много отворени наведнъж и кои сигнали приема. */
export interface Pot { key: string; start: number; slice: number; maxOpen: number; accept: (e: Entry) => boolean; scaled?: boolean }
export const POTS: Record<"short" | "long", Pot[]> = {
  // без суровини: Yahoo не дава надеждна цена при отварянето им. Без крипто: в теста там таксите изядоха най-много. Сумата е по-малка, когато пазарът е нервен (lib/risk.ts).
  short: [{ key: "1", start: START / 2, slice: 0.2, maxOpen: 5, scaled: true, accept: (e) => e.horizon === 1 && e.cls !== "commodity" && e.cls !== "crypto" }],
  long: LONG_TERMS.map((h) => ({ key: String(h), start: START / 2 / LONG_TERMS.length, slice: 1 / 3, maxOpen: 3, accept: (e: Entry) => e.horizon === h && TRADED.includes(e.kind) })),
};

export interface PaperState { start: number; startDay: number; spy: [number, number][] }
export interface Trade {
  id: string; symbol: string; name: string; cls: AssetClass; kind: Kind; horizon: number; dir: 1 | -1;
  openDay: number; closeDay: number | null; held: number; size: number; stopped: boolean; ret: number | null; pl: number | null; status: "open" | "closed" | "skipped";
}

const day = (t: number) => Math.floor(t / 86400);

/** Една каса, ден по ден: сутрин влиза, вечер излиза. Едно и също въвеждане дава един и същ резултат. */
export function replay(entries: Entry[], pot: Omit<Pot, "key">, startDay: number) {
  const { start, slice, maxOpen } = pot, ev: { d: number; o: 0 | 1; e: Entry }[] = [];
  for (const e of entries) {
    if (e.signalDay < startDay || e.entryDay === null || !pot.accept(e)) continue;
    ev.push({ d: e.entryDay, o: 0, e });
    if (e.closed && e.exitDay !== null) ev.push({ d: e.exitDay, o: 1, e });
  }
  // при много сигнали в един ден първо са надеждните, после най-силните акции, накрая тестовите
  const rank: Record<Kind, number> = { reliable: 0, strength: 1, test: 2 };
  ev.sort((a, b) => a.d - b.d || a.o - b.o || rank[a.e.kind] - rank[b.e.kind] || a.e.id.localeCompare(b.e.id));
  let realized = start, used = 0;
  const trades = new Map<string, Trade>(), curve: [number, number][] = [[startDay, start]];
  for (const { d, o, e } of ev) {
    if (o === 0) {
      const open = [...trades.values()].filter((t) => t.status === "open").length;
      const want = realized * slice * (pot.scaled ? e.size ?? 1 : 1), size = Math.min(want, realized - used);
      const ok = open < maxOpen && size >= want * 0.5;
      trades.set(e.id, {
        id: e.id, symbol: e.symbol, name: e.name, cls: e.cls, kind: e.kind, horizon: e.horizon, dir: e.dir,
        openDay: d, closeDay: null, held: e.barsHeld, stopped: !!e.stopped, size: ok ? size : 0, ret: ok ? e.ret : null, pl: ok && e.ret !== null ? size * e.ret : null, status: ok ? "open" : "skipped",
      });
      if (ok) used += size;
    } else {
      const t = trades.get(e.id);
      if (!t || t.status !== "open") continue;
      t.status = "closed"; t.closeDay = d; t.ret = e.ret; t.stopped = !!e.stopped; t.pl = t.size * (e.ret ?? 0);
      realized += t.pl; used -= t.size;
      if (curve[curve.length - 1][0] === d) curve[curve.length - 1][1] = realized; else curve.push([d, realized]);
    }
  }
  const all = [...trades.values()];
  return { start, realized, used, curve, open: all.filter((t) => t.status === "open"), closed: all.filter((t) => t.status === "closed"), skipped: all.filter((t) => t.status === "skipped").length };
}

/** Събира няколко каси в една сметка. */
export function account(entries: Entry[], pots: Pot[], startDay: number) {
  const parts = pots.map((p) => ({ key: p.key, ...replay(entries, p, startDay) }));
  const start = parts.reduce((a, p) => a + p.start, 0), realized = parts.reduce((a, p) => a + p.realized, 0), used = parts.reduce((a, p) => a + p.used, 0);
  const open = parts.flatMap((p) => p.open), closed = parts.flatMap((p) => p.closed).sort((a, b) => b.closeDay! - a.closeDay! || a.id.localeCompare(b.id));
  const equity = realized + open.reduce((a, t) => a + (t.pl ?? 0), 0);
  // обща линия: сборът на всички каси във всеки ден, в който някоя се е променила
  const days = [...new Set(parts.flatMap((p) => p.curve.map((c) => c[0])))].sort((a, b) => a - b);
  const curve: [number, number][] = days.map((d) => [d, parts.reduce((a, p) => a + p.curve.filter((c) => c[0] <= d).at(-1)![1], 0)]);
  let peak = start, dd = 0;
  for (const [, v] of curve) { peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
  const sum = (l: Trade[]) => ({ closed: l.length, wins: l.filter((t) => t.pl! > 0).length, pl: l.reduce((a, t) => a + t.pl!, 0) });
  return {
    start, equity, realized, cash: realized - used, invested: used, pl: equity - start, plPct: equity / start - 1, maxDrawdown: dd, curve,
    open: open.sort((a, b) => b.openDay - a.openDay || a.id.localeCompare(b.id)), closed: closed.slice(0, 300), count: closed.length,
    wins: closed.filter((t) => t.pl! > 0).length, skipped: parts.reduce((a, p) => a + p.skipped, 0),
    terms: parts.map((p) => ({ hold: Number(p.key), open: p.open.length, ...sum(p.closed) })),
  };
}
export type Account = ReturnType<typeof account>;

/** Извиква се след всяко обновяване на дневника: пази цените на S&P 500 от началото на сметката, за сравнение. */
export async function updatePaper(entries: Entry[], spy: Candle[] | undefined) {
  const s = (await readStore<PaperState>(FILE)) || {
    start: START, spy: [],
    startDay: entries.length ? Math.min(...entries.map((e) => e.signalDay)) : day(Date.now() / 1000),
  };
  if (spy?.length) {
    const from = spy.findLastIndex((c) => day(c.t) <= s.startDay);
    s.spy = spy.slice(Math.max(0, from)).map((c) => [day(c.t), c.c]);
  }
  await writeStore(FILE, s);
}

/** Започва отначало: само сигналите от утре нататък, отново 10 000 €. Дневникът остава непроменен. */
export async function resetPaper() {
  await writeStore(FILE, { start: START, startDay: day(Date.now() / 1000) + 1, spy: [] } satisfies PaperState);
}

export async function getPaper() {
  const s = await readStore<PaperState>(FILE), entries = (await readStore<Entry[]>("journal.json")) || [];
  const startDay = s?.startDay ?? (entries.length ? Math.min(...entries.map((e) => e.signalDay)) : day(Date.now() / 1000));
  const short = account(entries, POTS.short, startDay), long = account(entries, POTS.long, startDay), spy = s?.spy || [];
  const spyPct = spy.length > 1 ? spy[spy.length - 1][1] / spy[0][1] - 1 : null;
  const equity = short.equity + long.equity;
  return { start: START, startDay, equity, pl: equity - START, plPct: equity / START - 1, short, long, spy, spyPct };
}
export type Paper = Awaited<ReturnType<typeof getPaper>>;
