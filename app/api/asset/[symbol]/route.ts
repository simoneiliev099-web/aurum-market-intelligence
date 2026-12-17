import { NextResponse } from "next/server";
import { analyze, analyzeShort } from "@/lib/indicators";
import { trOf } from "@/lib/i18n/server";
import { assetNews, getHistory, getIntraday } from "@/lib/market";
import { aggregateSentiment } from "@/lib/sentiment";
import { computeTechnicals } from "@/lib/technicals";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol: raw } = await ctx.params, tr = await trOf(req);
  const symbol = decodeURIComponent(raw).toUpperCase();
  const h = await getHistory(symbol, "5y").catch(() => null);
  if (!h) return NextResponse.json({ error: "Няма данни за този символ" }, { status: 404 });
  const [news, intraday] = await Promise.all([assetNews(symbol, h.name, h.cls).catch(() => []), h.demo ? null : getIntraday(symbol)]);
  const sentiment = aggregateSentiment(news.slice(0, 20).map((n) => n.title));
  const tech = computeTechnicals(h.candles, tr);
  const a = analyze(h.candles, h.cls, sentiment, tech.consensus, tr);
  const s = analyzeShort(h.candles, h.cls, sentiment, tech.consensus, tr);
  return NextResponse.json({
    symbol,
    name: h.name,
    cls: h.cls,
    currency: h.cls === "forex" ? "" : h.currency,
    exchange: h.exchange,
    demo: h.demo,
    candles: h.candles,
    intraday,
    metrics: a.metrics,
    signal: a.signal,
    backtest: a.backtest,
    series: { ...a.series, ema9: s.ema9, ema21: s.ema21 },
    short: { signal: s.signal, backtest: s.backtest, plan: s.plan },
    technicals: { readings: tech.readings, summary: tech.summary, pivots: tech.pivots, fib: tech.fib },
    returns: a.returns,
    news,
    sentiment,
  });
}
