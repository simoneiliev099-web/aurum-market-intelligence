import type { Entry, Kind } from "./journal";
import type { Candle } from "./indicators";
import type { AssetClass } from "./universe";
import type { Horizon } from "./brain";
import { readStore, writeStore } from "./store";
import { TRADED } from "./safety";

/**
 * Виртуална сметка: 10 000 € фалшиви пари, които следват сигналите от дневника.
 * Не тегли нищо само: изчислява се от записите в дневника, затова няма как да „поправи“ миналото.
 * Влиза само в най-сигурните и по-сигурните сигнали (lib/safety.ts), не и в рисковите тестови.
 * Правила: всеки такъв сигнал получава 10% от сметката (по приключените сделки), най-много 10 наведнъж.
 * Влиза на отварянето на следващия ден и излиза след 5 или 20 дни, точно като в дневника. Разходите са вътре.
 */
export const START = 10_000;
export const SLICE = 0.1;
export const MAX_OPEN = 10;
const FILE = "paper.json";

export interface PaperState { start: number; startDay: number; spy: [number, number][] }
export interface Trade {
  id: string; symbol: string; name: string; cls: AssetClass; kind: Kind; horizon: Horizon; dir: 1 | -1;
  openDay: number; closeDay: number | null; held: number; size: number; ret: number | null; pl: number | null; status: "open" | "closed" | "skipped";
}

const day = (t: number) => Math.floor(t / 86400);

/** Минава през сигналите по реда на дните: сутрин влиза, вечер излиза. Едно и също въвеждане дава един и същ резултат. */
export function replay(entries: Entry[], start: number, startDay: number) {
  const ev: { d: number; o: 0 | 1; e: Entry }[] = [];
  for (const e of entries) {
    if (e.signalDay < startDay || e.entryDay === null || !TRADED.includes(e.kind)) continue;
    ev.push({ d: e.entryDay, o: 0, e });
    if (e.closed && e.exitDay !== null) ev.push({ d: e.exitDay, o: 1, e });
  }
  // при много сигнали в един ден първо са надеждните, после тестовите, накрая най-силните акции
  const rank: Record<Kind, number> = { reliable: 0, test: 1, strength: 2 };
  ev.sort((a, b) => a.d - b.d || a.o - b.o || rank[a.e.kind] - rank[b.e.kind] || a.e.id.localeCompare(b.e.id));
  let realized = start, used = 0;
  const trades = new Map<string, Trade>(), curve: [number, number][] = [[startDay, start]];
  for (const { d, o, e } of ev) {
    if (o === 0) {
      const open = [...trades.values()].filter((t) => t.status === "open").length;
      const size = Math.min(realized * SLICE, realized - used);
      const ok = open < MAX_OPEN && size >= realized * SLICE * 0.5;
      trades.set(e.id, {
        id: e.id, symbol: e.symbol, name: e.name, cls: e.cls, kind: e.kind, horizon: e.horizon, dir: e.dir,
        openDay: d, closeDay: null, held: e.barsHeld, size: ok ? size : 0, ret: ok ? e.ret : null, pl: ok && e.ret !== null ? size * e.ret : null, status: ok ? "open" : "skipped",
      });
      if (ok) used += size;
    } else {
      const t = trades.get(e.id);
      if (!t || t.status !== "open") continue;
      t.status = "closed"; t.closeDay = d; t.ret = e.ret; t.pl = t.size * (e.ret ?? 0);
      realized += t.pl; used -= t.size;
      if (curve[curve.length - 1][0] === d) curve[curve.length - 1][1] = realized; else curve.push([d, realized]);
    }
  }
  const all = [...trades.values()], open = all.filter((t) => t.status === "open"), closed = all.filter((t) => t.status === "closed");
  const unreal = open.reduce((a, t) => a + (t.pl ?? 0), 0), equity = realized + unreal;
  let peak = start, dd = 0;
  for (const [, v] of curve) { peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
  const kinds = TRADED.map((kind) => {
    const c = closed.filter((t) => t.kind === kind);
    return { kind, closed: c.length, wins: c.filter((t) => t.pl! > 0).length, pl: c.reduce((a, t) => a + t.pl!, 0) };
  });
  return {
    start, startDay, equity, realized, cash: realized - used, invested: used, pl: equity - start, plPct: equity / start - 1, maxDrawdown: dd,
    curve, open, closed: closed.sort((a, b) => b.closeDay! - a.closeDay!), skipped: all.filter((t) => t.status === "skipped").length,
    wins: closed.filter((t) => t.pl! > 0).length, kinds,
  };
}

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
  const r = replay(entries, s?.start ?? START, startDay), spy = s?.spy || [];
  const spyPct = spy.length > 1 ? spy[spy.length - 1][1] / spy[0][1] - 1 : null;
  return { ...r, spy, spyPct, closed: r.closed.slice(0, 300) };
}
export type Paper = Awaited<ReturnType<typeof getPaper>>;
