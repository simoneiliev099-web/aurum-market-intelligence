"use client";
import { useTr } from "@/components/Lang";
import { use, useEffect, useRef, useState } from "react";
import AIPanel from "@/components/AIPanel";
import AssetVerdict from "@/components/AssetVerdict";
import { useBrain } from "@/components/useBrain";
import InvestmentChecker, { PositionSummary } from "@/components/InvestmentChecker";
import NewsList, { News } from "@/components/NewsList";
import PriceChart from "@/components/PriceChart";
import ScoreBar from "@/components/ScoreBar";
import SizeCalc from "@/components/SizeCalc";
import { cls, fmtPct, fmtPrice } from "@/lib/format";
import { AssetClass, CLASS_LABEL } from "@/lib/universe";
import { ema } from "@/lib/indicators";
import { useMemo } from "react";

interface AssetData {
  symbol: string; name: string; cls: AssetClass; currency: string; exchange: string; demo: boolean;
  candles: { t: number; o: number; h: number; l: number; c: number; v: number }[];
  metrics: Record<string, number | null>;
  signal: { score: number; label: string; tone: string; components: { key: string; label: string; value: number; weight: number; note: string }[] };
  backtest: { samples: number; signalDays: number; hitRate: number | null; baseRate: number; avgFwdSignal: number | null; avgFwdAll: number; edge: number | null; horizon: number; verdict: string };
  series: { sma50: (number | null)[]; sma200: (number | null)[]; ema9: (number | null)[]; ema21: (number | null)[] };
  intraday: { t: number; o: number; h: number; l: number; c: number; v: number }[] | null;
  short: {
    signal: AssetData["signal"];
    backtest: AssetData["backtest"] & { shortHitRate: number | null; shortSignals: number; combinedAccuracy: number | null };
    plan: { direction: "long" | "short" | "wait"; entry: number; stop: number; target: number; riskPct: number; rewardPct: number; rr: number; probTarget: number | null; probStop: number | null; holdDays: number };
  };
  technicals: {
    readings: { name: string; group: string; value: string; vote: "buy" | "sell" | "neutral"; note: string }[];
    summary: { buy: number; sell: number; neutral: number; score: number; label: string };
    pivots: { p: number; r1: number; r2: number; r3: number; s1: number; s2: number; s3: number };
    fib: { level: string; price: number }[];
  };
  returns: number[];
  news: News[];
  sentiment: number | null;
}

const VOTE = { buy: "КУПИ", sell: "ПРОДАЙ", neutral: "НЕУТР." } as const;
const RANGES = [{ l: "1М", d: 31 }, { l: "3М", d: 92 }, { l: "6М", d: 183 }, { l: "1Г", d: 365 }, { l: "2Г", d: 730 }, { l: "5Г", d: 1830 }];

function Gauge({ score }: { score: number }) {
  const a = ((score + 100) / 200) * Math.PI;
  const x = 100 - 80 * Math.cos(a);
  const y = 100 - 80 * Math.sin(a);
  return (
    <svg viewBox="0 0 200 116" style={{ width: "100%", maxWidth: 260 }}>
      <defs>
        <linearGradient id="g" x1="0" x2="1"><stop offset="0" stopColor="#e8737d" /><stop offset=".5" stopColor="#efe3c4" /><stop offset="1" stopColor="#4fd1a5" /></linearGradient>
      </defs>
      <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="12" strokeLinecap="round" />
      <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="url(#g)" strokeWidth="3" strokeLinecap="round" opacity=".9" />
      <circle cx={x} cy={y} r="8" fill="#0d0d10" stroke="#f1d98a" strokeWidth="3" />
      <text x="100" y="96" textAnchor="middle" fill="#efe3c4" fontSize="34" fontFamily="var(--font-serif)">{score > 0 ? "+" : ""}{score}</text>
    </svg>
  );
}

export default function AssetPage({ params }: { params: Promise<{ symbol: string }> }) {
  const tr = useTr();
  const { symbol } = use(params);
  const [data, setData] = useState<AssetData | null>(null);
  const [err, setErr] = useState(false);
  const [range, setRange] = useState(183);
  const [horizon, setHorizon] = useState<"short" | "long">("short");
  const [interval, setInterval] = useState<"1d" | "1h">("1d");
  const position = useRef<PositionSummary | null>(null);
  const state = useBrain();
  const sym = decodeURIComponent(symbol).toUpperCase();
  const row = state.brain?.rows.find((r) => r.symbol === sym) ?? null;
  const [aiNews, setAiNews] = useState<{ items: { title: string; effect: number | null }[]; good: number; bad: number; count: number } | null>(null);

  useEffect(() => {
    let on = true;
    setData(null); setErr(false); setAiNews(null);
    fetch(`/api/asset/${symbol}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      if (!on) return;
      setData(d);
      fetch(`/api/ai-news?symbol=${symbol}`).then((r) => r.json()).then((a) => { if (on && a.model) setAiNews(a); }).catch(() => {});
    }).catch(() => { if (on) setErr(true); });
    return () => { on = false; };
  }, [symbol]);

  const chart = useMemo(() => {
    if (!data) return null;
    if (interval === "1h" && data.intraday && data.intraday.length > 30) {
      const cl = data.intraday.map((c) => c.c);
      return { candles: data.intraday, lines: [{ data: ema(cl, 9), color: "#d4af37" }, { data: ema(cl, 21), color: "rgba(239,227,196,0.55)", dashed: true, width: 1 as const }], intraday: true };
    }
    return horizon === "short"
      ? { candles: data.candles, lines: [{ data: data.series.ema9, color: "#d4af37" }, { data: data.series.ema21, color: "rgba(239,227,196,0.55)", dashed: true, width: 1 as const }], intraday: false }
      : { candles: data.candles, lines: [{ data: data.series.sma50, color: "#d4af37" }, { data: data.series.sma200, color: "rgba(239,227,196,0.55)", dashed: true, width: 1 as const }], intraday: false };
  }, [data, interval, horizon]);

  if (err) return <main className="shell"><div className="demo-banner">{tr("Не успях да заредя този актив. Провери символа (напр. TSLA, BTC-USD, EURUSD=X).")}</div></main>;
  if (!data) return (
    <main className="shell">
      <div className="skeleton" style={{ height: 90, margin: "40px 0 26px", maxWidth: 520 }} />
      <div className="grid g-main"><div className="skeleton" style={{ height: 480 }} /><div className="skeleton" style={{ height: 480 }} /></div>
    </main>
  );

  const m = data.metrics;
  const sig = horizon === "short" ? data.short.signal : data.signal;
  const bt = horizon === "short" ? data.short.backtest : data.backtest;
  const raw = data.short.plan, sure = !!row?.m5.reliable, dir = sure ? (row!.m5.diff > 0 ? 1 : -1) : raw.direction === "short" ? -1 : 1;
  // Посока показваме само при надежден сигнал. Нивата са по ATR, за ориентир.
  const same = (raw.direction === "short" ? -1 : 1) === dir;
  const plan = { ...raw, direction: sure ? (dir > 0 ? "long" as const : "short" as const) : "wait" as const, stop: raw.entry * (1 - dir * raw.riskPct), target: raw.entry * (1 + dir * raw.rewardPct), probTarget: same ? raw.probTarget : null, probStop: same ? raw.probStop : null };
  const effect = new Map(aiNews?.items.map((i) => [i.title, i.effect]));
  const news = data.news.map((n) => ({ ...n, sentiment: effect.get(n.title) ?? n.sentiment }));
  const tech = data.technicals;
  const groups = ["Осцилатори", "Тренд", "Обем", "Средни"];

  return (
    <main className="shell fade-in">

      <section className="asset-head">
        <div style={{ flex: 1, minWidth: 280 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="chip">{tr(CLASS_LABEL[data.cls])}</span>
            <span className="faint" style={{ fontSize: 13 }}>{data.symbol}{data.exchange ? ` · ${data.exchange}` : ""}</span>
          </div>
          <h1>{tr(data.name)}</h1>
          <div className="tabs" style={{ marginTop: 18 }}>
            <button className={horizon === "short" ? "on" : ""} onClick={() => { setHorizon("short"); setRange(183); }}>{tr("Краткосрочно · дни")}</button>
            <button className={horizon === "long" ? "on" : ""} onClick={() => { setHorizon("long"); setRange(730); setInterval("1d"); }}>{tr("Дългосрочно · месеци")}</button>
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="asset-price num gold-text">{fmtPrice(m.price, data.currency)}</div>
          <div className="num" style={{ marginTop: 8, display: "flex", gap: 16, justifyContent: "flex-end", fontSize: 14 }}>
            <span className={cls(m.change1d)}>{tr("1Д ")}{fmtPct(m.change1d, 2)}</span>
            <span className={cls(m.change1m)}>{tr("1М ")}{fmtPct(m.change1m)}</span>
            <span className={cls(m.change1y)}>{tr("1Г ")}{fmtPct(m.change1y)}</span>
          </div>
        </div>
      </section>

      <section className="grid g-main" style={{ marginBottom: 20 }}>
        <div className="panel panel-pad">
          <div className="panel-title">
            <h3>{tr("Графика")}</h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {data.intraday && (
                <div className="tabs">
                  <button className={interval === "1h" ? "on" : ""} onClick={() => setInterval("1h")}>{tr("1 час")}</button>
                  <button className={interval === "1d" ? "on" : ""} onClick={() => setInterval("1d")}>{tr("1 ден")}</button>
                </div>
              )}
              {interval === "1d" && <div className="tabs">{RANGES.map((r) => <button key={r.l} className={range === r.d ? "on" : ""} onClick={() => setRange(r.d)}>{tr(r.l)}</button>)}</div>}
            </div>
          </div>
          {chart && <PriceChart candles={chart.candles} lines={chart.lines} days={chart.intraday ? 20 : range} intraday={chart.intraday} />}
          <div className="faint" style={{ fontSize: 12, marginTop: 8 }}>
            <span style={{ color: "#d4af37" }}>━</span> {horizon === "short" || interval === "1h" ? "EMA 9" : tr("50-дневна средна")} &nbsp; <span style={{ color: "rgba(239,227,196,.6)" }}>┅</span> {horizon === "short" || interval === "1h" ? "EMA 21" : tr("200-дневна средна")}
          </div>
        </div>
        <AssetVerdict symbol={sym} cls={data.cls} state={state} row={row} />
      </section>

      <section style={{ marginBottom: 20 }}>
        <SizeCalc key={sym} symbol={sym} name={data.name} cls={data.cls} currency={data.currency} price={raw.entry} riskPct={raw.riskPct} />
      </section>

      <section className="expert-only" style={{ marginBottom: 20 }}>
        <div className="panel panel-pad">
          <div className="panel-title"><h3>{tr("Сбор от индикатори (не е доказан) · ")}{horizon === "short" ? tr("дни") : tr("месеци")}</h3><span className={`badge tone-${sig.tone}`}>{tr(sig.label)}</span></div>
          <div style={{ display: "grid", placeItems: "center" }}><Gauge score={sig.score} /></div>
          <div style={{ marginTop: 8 }}>
            {sig.components.map((c) => (
              <div className="comp" key={c.key}>
                <span className="muted">{tr(c.label)}</span>
                <ScoreBar value={c.value} max={1} />
                <b className={`num ${cls(c.value)}`} style={{ textAlign: "right" }}>{Math.round(c.value * 100)}</b>
                <span className="note">{tr(c.note)}</span>
              </div>
            ))}
          </div>
          <div className="verdict" style={{ marginTop: 16, padding: 16 }}>
            <div className="stat-label" style={{ marginBottom: 6 }}>{tr("Колко е познавал този сбор тук")}</div>
            {horizon === "short" && data.short.backtest.combinedAccuracy != null ? (
              <div className="num" style={{ fontSize: 14 }}>
                {tr("Краткосрочният сигнал е познал посоката за ")}{bt.horizon} {tr(" дни в ")}<b className="gold-text">{Math.round(data.short.backtest.combinedAccuracy * 100)}%</b> {tr(" от случаите (")}{bt.signalDays} {tr(" сигнала „купи“, ")}{data.short.backtest.shortSignals} {tr(" „продай“; 50% е случайност).")}<div className="muted" style={{ marginTop: 6 }}>{tr(bt.verdict)}</div>
              </div>
            ) : bt.hitRate !== null ? (
              <div className="num" style={{ fontSize: 14 }}>
                {tr("При сигнал „купувай“ цената е била по-висока след ")}{bt.horizon} {tr(" дни в ")}<b className="gold-text">{Math.round(bt.hitRate * 100)}%</b> {tr(" от случаите (базово: ")}{Math.round(bt.baseRate * 100)}%, {bt.signalDays} {tr(" сигнала).")}<div className="muted" style={{ marginTop: 6 }}>{tr(bt.verdict)}</div>
              </div>
            ) : <div className="muted" style={{ fontSize: 14 }}>{tr(bt.verdict)}</div>}
          </div>
        </div>
      </section>

      <section className="grid g-main expert-only" style={{ marginBottom: 20 }}>
        <div className="panel panel-pad">
          <div className="panel-title">
            <div><div className="eyebrow">{tr("Краткосрочно · до ")}{plan.holdDays} {tr(" дни")}</div><h3 style={{ marginTop: 6 }}>{tr("Примерни нива")}</h3></div>
            <span className={`serif dir-${plan.direction}`} style={{ fontSize: 26 }}>{plan.direction === "long" ? tr("▲ Купи") : plan.direction === "short" ? tr("▼ Продай") : tr("◆ Няма сигнал")}</span>
          </div>
          {plan.direction === "wait" ? (
            <p className="muted">{tr("Няма надежден сигнал, затова няма препоръчана сделка. Нивата показват само къде биха били стопът и целта при ")}{dir > 0 ? tr("покупка") : tr("продажба")}.</p>
          ) : null}
          <div className="plan num">
            <div><div className="k">{tr("Вход")}</div><div className="v">{fmtPrice(plan.entry, data.currency)}</div></div>
            <div><div className="k">{tr("Стоп-загуба")}</div><div className="v down">{fmtPrice(plan.stop, data.currency)}</div><div className="faint" style={{ fontSize: 12 }}>{tr("риск ")}{fmtPct(plan.riskPct, 1, false)}</div></div>
            <div><div className="k">{tr("Цел")}</div><div className="v up">{fmtPrice(plan.target, data.currency)}</div><div className="faint" style={{ fontSize: 12 }}>{tr("печалба ")}{fmtPct(plan.rewardPct, 1, false)}</div></div>
          </div>
          <div className="kv num">
            <div><span>{tr("Печалба : риск")}</span><b>{plan.rr.toFixed(1)} : 1</b></div>
            <div><span>{tr("Шанс целта първа")}</span><b className="gold-text">{plan.probTarget != null ? `${Math.round(plan.probTarget * 100)}%` : "—"}</b></div>
            <div><span>{tr("Шанс стопът първи")}</span><b>{plan.probStop != null ? `${Math.round(plan.probStop * 100)}%` : "—"}</b></div>
            <div><span>{tr("Познавал е в миналото")}</span><b>{data.short.backtest.combinedAccuracy != null ? `${Math.round(data.short.backtest.combinedAccuracy * 100)}%` : "—"}</b></div>
          </div>
          <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>{tr("Стоп на 1.5 × ATR, цел на 2.5 × ATR. Шансовете са от 4000 симулации върху реалните дневни движения без предположение за посока.")}</div>
          <div className="stat-label" style={{ margin: "22px 0 8px" }}>{tr("Ключови нива")}</div>
          <div className="kv num">
            <div><span>{tr("Съпротива R2 / R1")}</span><b>{fmtPrice(tech.pivots.r2, data.currency)} / {fmtPrice(tech.pivots.r1, data.currency)}</b></div>
            <div><span>{tr("Пивот")}</span><b>{fmtPrice(tech.pivots.p, data.currency)}</b></div>
            <div><span>{tr("Подкрепа S1 / S2")}</span><b>{fmtPrice(tech.pivots.s1, data.currency)} / {fmtPrice(tech.pivots.s2, data.currency)}</b></div>
            <div><span>{tr("Фибоначи 38.2 / 61.8%")}</span><b>{fmtPrice(tech.fib[2].price, data.currency)} / {fmtPrice(tech.fib[4].price, data.currency)}</b></div>
          </div>
        </div>
        <div className="panel panel-pad">
          <div className="panel-title"><h3>{tr("Индикатори")}</h3><span className={`badge tone-${tech.summary.score >= 50 ? "strong-buy" : tech.summary.score >= 15 ? "buy" : tech.summary.score <= -50 ? "strong-sell" : tech.summary.score <= -15 ? "sell" : "neutral"}`}>{tr(tech.summary.label)}</span></div>
          <div className="votebar" style={{ width: "100%", height: 8 }}>
            <span style={{ width: `${(tech.summary.buy / tech.readings.length) * 100}%`, background: "var(--up)" }} />
            <span style={{ width: `${(tech.summary.neutral / tech.readings.length) * 100}%`, background: "rgba(239,227,196,.25)" }} />
            <span style={{ width: `${(tech.summary.sell / tech.readings.length) * 100}%`, background: "var(--down)" }} />
          </div>
          <div className="num" style={{ display: "flex", justifyContent: "space-between", fontSize: 13, margin: "8px 0 4px" }}>
            <span className="up">{tr("Купи ")}{tech.summary.buy}</span><span className="muted">{tr("Неутрални ")}{tech.summary.neutral}</span><span className="down">{tr("Продай ")}{tech.summary.sell}</span>
          </div>
          <div className="scroll" style={{ maxHeight: 560 }}>
            <table className="ind-table num">
              <tbody>
                {groups.map((g) => {
                  const rs = tech.readings.filter((r) => r.group === g);
                  if (!rs.length) return null;
                  return [
                    <tr key={g}><td colSpan={3} className="ind-group">{tr(g)}</td></tr>,
                    ...rs.map((r) => (
                      <tr key={r.name} title={tr(r.note)}>
                        <td>{tr(r.name)}<div className="faint" style={{ fontSize: 11 }}>{tr(r.note)}</div></td>
                        <td style={{ textAlign: "right" }}>{tr(r.value)}</td>
                        <td style={{ textAlign: "right" }}><span className={`vote vote-${r.vote}`}>{tr(VOTE[r.vote])}</span></td>
                      </tr>
                    )),
                  ];
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section style={{ marginBottom: 20 }}>
        <AIPanel
          title={tr`Анализ: ${tr(data.name)}`}
          subtitle={tr("Числата, новините и твоята инвестиция от калкулатора, събрани в един текст.")}
          buttonLabel={tr("Анализирай")}
          buildPayload={() => ({
            mode: "asset",
            symbol: data.symbol, name: data.name, cls: data.cls,
            quant: {
              model: row && { m5: row.m5, m20: row.m20, rank: row.rank }, earnings: row?.earnings ?? null,
              currency: data.currency, price: m.price, changes: { d1: m.change1d, w1: m.change1w, m1: m.change1m, m3: m.change3m, m6: m.change6m, y1: m.change1y },
              rsi14: m.rsi14, sma50: m.sma50, sma200: m.sma200, macdHist: m.macdHist, atrPct: m.atrPct, annualVol: m.volAnnual, sharpe1y: m.sharpe1y,
              maxDrawdown1y: m.maxDrawdown1y, high52w: m.high52, low52w: m.low52, support60d: m.support, resistance60d: m.resistance,
              compositeSignal: { score: data.signal.score, label: data.signal.label, components: data.signal.components.map((c) => ({ [c.label]: Math.round(c.value * 100), note: c.note })) },
              signalBacktest: { hitRate: bt.hitRate, baseRate: bt.baseRate, edge: bt.edge, signals: bt.signalDays, horizonDays: bt.horizon },
              headlineSentiment: aiNews?.count ? (aiNews.good - aiNews.bad) / aiNews.count : data.sentiment,
              short: { score: data.short.signal.score, label: data.short.signal.label, plan: raw, accuracy: data.short.backtest.combinedAccuracy, buyHitRate: data.short.backtest.hitRate, sellHitRate: data.short.backtest.shortHitRate },
              technicals: { summary: tech.summary, readings: tech.readings.filter((r) => r.group !== "Средни") },
              pivots: tech.pivots, fib618: tech.fib[4].price,
            },
            headlines: data.news.map((n) => `${n.title} (${n.source}, ${new Date(n.published).toISOString().slice(0, 10)})`),
            position: position.current,
          })}
        />
      </section>

      <section style={{ marginBottom: 20 }}>
        <InvestmentChecker
          symbol={data.symbol} name={data.name} candles={data.candles} returns={data.returns} assetCls={data.cls} currency={data.cls === "forex" ? sym.slice(3, 6) : data.currency}
          onPosition={(p) => (position.current = p)}
        />
      </section>

      <section className="grid g-main news-row">
        <div className="panel panel-pad expert-only">
          <div className="panel-title"><h3>{tr("Ключови показатели")}</h3></div>
          <div className="kv num">
            <div><span>RSI (14)</span><b>{m.rsi14?.toFixed(0) ?? "—"}</b></div>
            <div><span>{tr("Волатилност (год.)")}</span><b>{fmtPct(m.volAnnual, 0, false)}</b></div>
            <div><span>{tr("50-дн. средна")}</span><b>{fmtPrice(m.sma50, data.currency)}</b></div>
            <div><span>{tr("200-дн. средна")}</span><b>{fmtPrice(m.sma200, data.currency)}</b></div>
            <div><span>{tr("52-седм. връх")}</span><b>{fmtPrice(m.high52, data.currency)}</b></div>
            <div><span>{tr("52-седм. дъно")}</span><b>{fmtPrice(m.low52, data.currency)}</b></div>
            <div><span>{tr("Подкрепа (60д)")}</span><b>{fmtPrice(m.support, data.currency)}</b></div>
            <div><span>{tr("Съпротива (60д)")}</span><b>{fmtPrice(m.resistance, data.currency)}</b></div>
            <div><span>{tr("Макс. спад (1г)")}</span><b className="down">{fmtPct(m.maxDrawdown1y)}</b></div>
            <div><span>{tr("Sharpe (1г)")}</span><b>{m.sharpe1y?.toFixed(2) ?? "—"}</b></div>
            <div><span>{tr("Дневен обхват (ATR)")}</span><b>{fmtPct(m.atrPct, 2, false)}</b></div>
            <div><span>{tr("3 / 6 месеца")}</span><b><span className={cls(m.change3m)}>{fmtPct(m.change3m)}</span> / <span className={cls(m.change6m)}>{fmtPct(m.change6m)}</span></b></div>
          </div>
        </div>
        <div className="panel panel-pad">
          <div className="panel-title"><h3>{tr("Новини")}</h3><span className="hint">{aiNews?.count ? tr`AI: ${aiNews.good} добри, ${aiNews.bad} лоши` : tr`${data.news.length} заглавия`}</span></div>
          <NewsList items={news} />
        </div>
      </section>

      <p className="footer">{tr("Анализ, не финансов съвет. Вероятностите са от модел върху миналото поведение на цената и не отчитат непредвидими събития. Графики: ")}<a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView Lightweight Charts™</a>.</p>
    </main>
  );
}
