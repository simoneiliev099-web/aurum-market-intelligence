import "server-only";
import { cached, getJson } from "./market";

export interface Quote { symbol: string; price: number; currency: string; at: number; bars: { t: number; h: number; l: number }[] }

/** Последна цена и 5-минутните върхове и дъна за последните 5 дни. */
export async function getQuote(symbol: string): Promise<Quote> {
  return cached(`quote:${symbol}`, 60_000, async () => {
    const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=5m&includePrePost=false`;
    const d = await getJson(`https://query1.finance.yahoo.com${path}`).catch(() => getJson(`https://query2.finance.yahoo.com${path}`));
    const r = d?.chart?.result?.[0], m = r?.meta;
    if (!m || !(m.regularMarketPrice > 0)) throw new Error(`Няма цена за ${symbol}`);
    // Лондон дава цените в пенсове
    const k = m.currency === "GBp" ? 0.01 : 1, q = r.indicators?.quote?.[0] || {};
    const bars = (r.timestamp || []).map((t: number, i: number) => ({ t: t * 1000, h: q.high?.[i] * k, l: q.low?.[i] * k })).filter((b: { h: number; l: number }) => b.h > 0 && b.l > 0);
    return { symbol, price: m.regularMarketPrice * k, currency: m.currency === "GBp" ? "GBP" : m.currency || "USD", at: (m.regularMarketTime || 0) * 1000, bars };
  });
}

/** Колко струва 1 единица from в to. */
export async function fxRate(from: string, to: string): Promise<number> {
  if (from === to) return 1;
  if (from === "GBp") return (await fxRate("GBP", to)) / 100;
  return (await getQuote(`${from}${to}=X`)).price;
}
