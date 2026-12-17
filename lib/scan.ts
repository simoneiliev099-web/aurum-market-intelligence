import "server-only";
import { analyze, analyzeShort } from "./indicators";
import { getHistory } from "./market";
import { computeTechnicals } from "./technicals";
import { AssetClass, UNIVERSE } from "./universe";

export interface ScanRow {
  symbol: string;
  name: string;
  cls: AssetClass;
  price: number;
  change1d: number | null;
  change1w: number | null;
  change1m: number | null;
  change1y: number | null;
  vol: number;
  rsi: number | null;
  // дългосрочно
  score: number;
  label: string;
  tone: string;
  edge: number | null;
  // краткосрочно
  sScore: number;
  sLabel: string;
  sTone: string;
  sAccuracy: number | null;
  sDirection: string;
  sProbTarget: number | null;
  // консенсус на индикаторите
  techBuy: number;
  techSell: number;
  techNeutral: number;
  currency: string;
  demo: boolean;
}

async function pool<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

let last: { at: number; rows: ScanRow[] } | null = null;
let inflight: Promise<ScanRow[]> | null = null;

export async function scanUniverse(): Promise<ScanRow[]> {
  if (last && Date.now() - last.at < 10 * 60_000) return last.rows;
  if (inflight) return inflight;
  inflight = (async () => {
    const rows = await pool(UNIVERSE, 8, async (u): Promise<ScanRow | null> => {
      try {
        const h = await getHistory(u.symbol, "2y");
        if (h.candles.length < 120) return null;
        const t = computeTechnicals(h.candles);
        const a = analyze(h.candles, u.cls, null, t.consensus);
        const s = analyzeShort(h.candles, u.cls, null, t.consensus);
        return {
          symbol: u.symbol, name: u.name, cls: u.cls,
          price: a.metrics.price, change1d: a.metrics.change1d, change1w: a.metrics.change1w, change1m: a.metrics.change1m, change1y: a.metrics.change1y,
          vol: a.metrics.volAnnual, rsi: a.metrics.rsi14,
          score: a.signal.score, label: a.signal.label, tone: a.signal.tone, edge: a.backtest.edge,
          sScore: s.signal.score, sLabel: s.signal.label, sTone: s.signal.tone, sAccuracy: s.backtest.combinedAccuracy,
          sDirection: s.plan.direction, sProbTarget: s.plan.probTarget,
          techBuy: t.summary.buy, techSell: t.summary.sell, techNeutral: t.summary.neutral,
          currency: u.cls === "forex" ? "" : h.currency,
          demo: h.demo,
        };
      } catch {
        return null;
      }
    });
    let clean = rows.filter((r): r is ScanRow => r !== null);
    // ако имаме реални данни, не смесваме с демо (символи, които Yahoo не е върнал)
    if (clean.some((r) => !r.demo)) clean = clean.filter((r) => !r.demo);
    clean.sort((a, b) => b.score - a.score);
    last = { at: Date.now(), rows: clean };
    return clean;
  })();
  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}
