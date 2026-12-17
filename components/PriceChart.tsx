"use client";
import { useEffect, useRef } from "react";
import { CandlestickSeries, ColorType, createChart, HistogramSeries, IChartApi, LineSeries, UTCTimestamp } from "lightweight-charts";

interface Candle { t: number; o: number; h: number; l: number; c: number; v: number }

export interface ChartLine { data: (number | null)[]; color: string; dashed?: boolean; width?: 1 | 2 }

export default function PriceChart({ candles, lines, days, intraday = false }: { candles: Candle[]; lines: ChartLine[]; days: number; intraday?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const chart = createChart(el.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#9a958a", fontFamily: "inherit", attributionLogo: false },
      grid: { vertLines: { color: "rgba(255,255,255,0.03)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(212,175,55,0.15)" },
      timeScale: { borderColor: "rgba(212,175,55,0.15)", timeVisible: intraday },
      crosshair: { vertLine: { color: "rgba(212,175,55,0.4)", labelBackgroundColor: "#a8842a" }, horzLine: { color: "rgba(212,175,55,0.4)", labelBackgroundColor: "#a8842a" } },
    });
    chartRef.current = chart;
    const t = (x: number) => x as UTCTimestamp;
    const cs = chart.addSeries(CandlestickSeries, {
      upColor: "#4fd1a5", downColor: "#e8737d", borderUpColor: "#4fd1a5", borderDownColor: "#e8737d", wickUpColor: "#4fd1a5aa", wickDownColor: "#e8737daa",
    });
    cs.setData(candles.map((c) => ({ time: t(c.t), open: c.o, high: c.h, low: c.l, close: c.c })));
    for (const ln of lines) {
      const s = chart.addSeries(LineSeries, { color: ln.color, lineWidth: ln.width ?? 2, lineStyle: ln.dashed ? 2 : 0, priceLineVisible: false, lastValueVisible: false });
      s.setData(candles.flatMap((c, i) => (ln.data[i] != null ? [{ time: t(c.t), value: ln.data[i] as number }] : [])));
    }
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    vol.setData(candles.map((c) => ({ time: t(c.t), value: c.v, color: c.c >= c.o ? "rgba(79,209,165,0.18)" : "rgba(232,115,125,0.18)" })));
    return () => { chart.remove(); chartRef.current = null; };
  }, [candles, lines, intraday]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !candles.length) return;
    const to = candles[candles.length - 1].t;
    const from = to - days * 86400;
    chart.timeScale().setVisibleRange({ from: from as UTCTimestamp, to: to as UTCTimestamp });
  }, [days, candles]);

  return <div ref={el} style={{ height: 560, width: "100%" }} />;
}
