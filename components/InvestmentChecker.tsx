"use client";
import { useEffect, useMemo, useState } from "react";
import FanChart from "./FanChart";
import { cls, fmtDuration, fmtMoney, fmtPct, fmtPrice } from "@/lib/format";
import { hitStats, medianOf, probAbove, simulate } from "@/lib/projection";
import { AssetClass, tradingDaysPerYear } from "@/lib/universe";

interface Candle { t: number; c: number }
type Bench = Record<string, { name: string; points: [number, number][] }>;

const BENCH = [
  { s: "SPY", n: "S&P 500" },
  { s: "GC=F", n: "Злато" },
  { s: "BTC-USD", n: "Bitcoin" },
];

function priceAt(points: [number, number][], t: number) {
  const p = points.find((x) => x[0] >= t);
  return p ? p[1] : null;
}

export interface PositionSummary { [k: string]: unknown }

export default function InvestmentChecker({ symbol, name, candles, returns, assetCls, currency, onPosition }: {
  symbol: string; name: string; candles: Candle[]; returns: number[]; assetCls: AssetClass; currency: string;
  onPosition: (p: PositionSummary | null) => void;
}) {
  const perYear = tradingDaysPerYear(assetCls);
  const last = candles[candles.length - 1];
  const defDate = new Date((last.t - 365 * 86400) * 1000).toISOString().slice(0, 10);
  const [mode, setMode] = useState<"date" | "price">("date");
  const [date, setDate] = useState(defDate);
  const [manualPrice, setManualPrice] = useState("");
  const [amount, setAmount] = useState("1000");
  const [target, setTarget] = useState("25");
  const [bench, setBench] = useState<Bench>({});

  useEffect(() => {
    BENCH.filter((b) => b.s !== symbol).forEach((b) =>
      fetch(`/api/history/${encodeURIComponent(b.s)}`).then((r) => r.json()).then((d) => setBench((x) => ({ ...x, [b.s]: { name: b.n, points: d.points } }))).catch(() => {}),
    );
  }, [symbol]);

  const buyT = Math.floor(new Date(date).getTime() / 1000);
  const buyPrice = mode === "date" ? candles.find((c) => c.t >= buyT)?.c ?? candles[0].c : parseFloat(manualPrice.replace(",", "."));
  const amt = parseFloat(amount.replace(",", ".")) || 0;
  const tgt = (parseFloat(target.replace(",", ".")) || 0) / 100;
  const valid = isFinite(buyPrice) && buyPrice > 0 && amt > 0;

  const res = useMemo(() => {
    if (!valid) return null;
    const units = amt / buyPrice;
    const value = units * last.c;
    const pnl = value - amt;
    const ret = value / amt - 1;
    const heldDays = mode === "date" ? Math.max(1, (last.t - buyT) / 86400) : null;
    const cagr = heldDays && heldDays > 60 ? Math.pow(1 + ret, 365 / heldDays) - 1 : null;
    const horizon = perYear * 3;
    const cps = [Math.round(perYear / 52), Math.round(perYear / 26), Math.round(perYear / 12), Math.round(perYear / 4), Math.round(perYear / 2), perYear, perYear * 2, perYear * 3];
    const beMult = buyPrice / last.c; // нужното движение до нулата
    const tgMult = (buyPrice * (1 + tgt)) / last.c;
    const simBE = simulate({ returns, cls: assetCls, horizonDays: horizon, paths: 3000, seed: 7 }, beMult, cps);
    const simTG = simulate({ returns, cls: assetCls, horizonDays: horizon, paths: 3000, seed: 7 }, tgMult);
    const probs = cps.map((d) => ({ d, p: probAbove(simBE.checkpoints.get(d)!, beMult), med: medianOf(simBE.checkpoints.get(d)!) }));
    const be = beMult > 1 ? hitStats(simBE.firstHit!) : null;
    const tg = hitStats(simTG.firstHit!);
    return { units, value, pnl, ret, heldDays, cagr, sim: simBE, probs, be, tg, beMult, tgMult };
  }, [valid, amt, buyPrice, last.c, last.t, mode, buyT, perYear, returns, assetCls, tgt]);

  const benchRows = useMemo(() => {
    if (!res || mode !== "date") return [];
    return Object.entries(bench).map(([s, b]) => {
      const a = priceAt(b.points, buyT);
      const z = b.points[b.points.length - 1]?.[1];
      return { s, name: b.name, ret: a && z ? z / a - 1 : null };
    });
  }, [bench, res, mode, buyT]);

  const labels = ["1 седм.", "2 седм.", "1 мес.", "3 мес.", "6 мес.", "1 год.", "2 год.", "3 год."];

  const verdict = useMemo(() => {
    if (!res) return null;
    const spy = benchRows.find((b) => b.s === "SPY")?.ret;
    let title: string;
    let body: string;
    if (res.ret > 0.02) {
      title = spy != null && spy > res.ret ? "Печелиш, но индексът е бил по-добър" : "Да, засега си е заслужавало";
      body = spy != null ? `Твоята доходност е ${fmtPct(res.ret)} срещу ${fmtPct(spy)} за S&P 500 за същия период.` : `Доходност ${fmtPct(res.ret)}.`;
    } else if (res.ret < -0.02) {
      title = "Засега не си е заслужавало";
      body = res.be
        ? `За да излезеш на нула, цената трябва да се качи с ${fmtPct(res.beMult - 1)}. По модела това се случва в ${Math.round(res.be.probability * 100)}% от сценариите за 3 години${res.be.medianDays ? `, типично за ${fmtDuration(res.be.medianDays, perYear)}` : ""}.`
        : "";
    } else {
      title = "Почти на нула";
      body = "Позицията е около входната цена.";
    }
    const p1y = res.probs[5].p;
    body += ` Вероятност да си на печалба след 1 година: ${Math.round(p1y * 100)}%.`;
    return { title, body };
  }, [res, benchRows, perYear]);

  useEffect(() => {
    if (!res) { onPosition(null); return; }
    onPosition({
      invested: amt, currency, buyPrice: +buyPrice.toPrecision(6), buyDate: mode === "date" ? date : "unknown", currentPrice: +last.c.toPrecision(6),
      currentValue: Math.round(res.value), returnPct: +(res.ret * 100).toFixed(1), annualizedPct: res.cagr != null ? +(res.cagr * 100).toFixed(1) : null,
      benchmarksSamePeriodPct: Object.fromEntries(benchRows.map((b) => [b.name, b.ret != null ? +(b.ret * 100).toFixed(1) : null])),
      targetReturnPct: +(tgt * 100).toFixed(0),
      monteCarlo: {
        probInProfit: Object.fromEntries(res.probs.map((p, i) => [labels[i], +(p.p * 100).toFixed(0)])),
        breakEven: res.be ? { probWithin3y: +(res.be.probability * 100).toFixed(0), medianDays: res.be.medianDays } : "already in profit",
        target: { probWithin3y: +(res.tg.probability * 100).toFixed(0), medianDays: res.tg.medianDays },
        assumedAnnualDrift: +(res.sim.annualDrift * 100).toFixed(1), annualVol: +(res.sim.annualVol * 100).toFixed(0),
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res, benchRows]);

  return (
    <div className="panel panel-pad">
      <div className="panel-title">
        <div>
          <div className="eyebrow">Калкулатор на инвестицията</div>
          <h2 style={{ marginTop: 6 }}>Заслужава ли си {name}?</h2>
        </div>
        <div className="tabs">
          <button className={mode === "date" ? "on" : ""} onClick={() => setMode("date")}>По дата</button>
          <button className={mode === "price" ? "on" : ""} onClick={() => setMode("price")}>По цена</button>
        </div>
      </div>

      <div className="grid g-3" style={{ marginBottom: 22 }}>
        {mode === "date" ? (
          <div className="field"><label>Дата на покупка</label><input type="date" value={date} max={new Date(last.t * 1000).toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} /></div>
        ) : (
          <div className="field"><label>Цена на покупка</label><input inputMode="decimal" placeholder={last.c.toFixed(2)} value={manualPrice} onChange={(e) => setManualPrice(e.target.value)} /></div>
        )}
        <div className="field"><label>Вложена сума ({currency})</label><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="field"><label>Цел за печалба, %</label><input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
      </div>

      {!res ? (
        <p className="muted">Въведи цена и сума.</p>
      ) : (
        <>
          <div className="grid g-4" style={{ marginBottom: 20 }}>
            <div><div className="stat-label">Покупна цена</div><div className="stat-value num" style={{ fontSize: 26 }}>{fmtPrice(buyPrice, currency)}</div></div>
            <div><div className="stat-label">Стойност сега</div><div className="stat-value num" style={{ fontSize: 26 }}>{fmtMoney(res.value, currency)}</div></div>
            <div><div className="stat-label">Печалба / загуба</div><div className={`stat-value num ${cls(res.pnl)}`} style={{ fontSize: 26 }}>{fmtMoney(res.pnl, currency)}</div><div className={`stat-sub ${cls(res.ret)}`}>{fmtPct(res.ret)}</div></div>
            <div><div className="stat-label">Годишно</div><div className={`stat-value num ${cls(res.cagr)}`} style={{ fontSize: 26 }}>{res.cagr != null ? fmtPct(res.cagr) : "—"}</div><div className="stat-sub">{res.heldDays ? `${Math.round(res.heldDays)} дни държане` : ""}</div></div>
          </div>

          {verdict && (
            <div className="verdict" style={{ marginBottom: 22 }}>
              <h4 className="gold-text">{verdict.title}</h4>
              <div style={{ color: "#d9d4c8", fontSize: 14 }}>{verdict.body}</div>
            </div>
          )}

          {benchRows.length > 0 && (
            <div style={{ marginBottom: 22 }}>
              <div className="stat-label" style={{ marginBottom: 8 }}>Същата сума за същия период в…</div>
              <div className="grid g-4">
                <div className="panel panel-pad" style={{ padding: 14 }}><div className="muted" style={{ fontSize: 12 }}>{name}</div><div className={`num ${cls(res.ret)}`} style={{ fontSize: 20, fontWeight: 600 }}>{fmtPct(res.ret)} · {fmtMoney(res.value, currency)}</div></div>
                {benchRows.map((b) => (
                  <div key={b.s} className="panel panel-pad" style={{ padding: 14 }}>
                    <div className="muted" style={{ fontSize: 12 }}>{b.name}</div>
                    <div className={`num ${cls(b.ret)}`} style={{ fontSize: 20, fontWeight: 600 }}>{fmtPct(b.ret)} · {b.ret != null ? fmtMoney(amt * (1 + b.ret), currency) : "—"}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid g-2">
            <div>
              <div className="stat-label" style={{ marginBottom: 8 }}>Прогнозна стойност · 3000 сценария</div>
              <FanChart days={res.sim.days} p05={res.sim.p05} p25={res.sim.p25} p50={res.sim.p50} p75={res.sim.p75} p95={res.sim.p95} base={res.value} line={amt} perYear={perYear} />
              <div className="faint" style={{ fontSize: 12, marginTop: 6 }}>
                Плътна линия: медиана. Тъмна зона: 50% от сценариите. Светла: 90%. Модел: bootstrap на реалните дневни движения, тренд {fmtPct(res.sim.annualDrift)} годишно (свит към дългосрочната норма), волатилност {fmtPct(res.sim.annualVol, 0, false)}.
              </div>
            </div>
            <div>
              <div className="stat-label" style={{ marginBottom: 8 }}>Вероятност да си на печалба</div>
              {res.probs.map((p, i) => (
                <div className="prob-row" key={p.d}>
                  <span className="muted">{labels[i]}</span>
                  <div className="bar"><span style={{ left: 0, width: `${p.p * 100}%`, background: "linear-gradient(90deg, #a8842a, #f1d98a)" }} /></div>
                  <b className="num" style={{ textAlign: "right" }}>{Math.round(p.p * 100)}%</b>
                </div>
              ))}
              <div className="kv" style={{ marginTop: 14 }}>
                <div><span>До нулата</span><b className="num">{res.be ? (res.be.medianDays ? fmtDuration(res.be.medianDays, perYear) : "> 3 год.") : "вече си на печалба"}</b></div>
                <div><span>Шанс за 3 год.</span><b className="num">{res.be ? `${Math.round(res.be.probability * 100)}%` : "—"}</b></div>
                <div><span>До целта +{Math.round(tgt * 100)}%</span><b className="num">{res.tgMult <= 1 ? "постигната" : res.tg.medianDays ? fmtDuration(res.tg.medianDays, perYear) : "> 3 год."}</b></div>
                <div><span>Шанс за 3 год.</span><b className="num">{res.tgMult <= 1 ? "—" : `${Math.round(res.tg.probability * 100)}%`}</b></div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
