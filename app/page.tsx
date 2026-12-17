"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AIPanel from "@/components/AIPanel";
import NewsList, { News } from "@/components/NewsList";
import ScoreBar from "@/components/ScoreBar";
import SearchBar from "@/components/SearchBar";
import Tip from "@/components/Tip";
import { chance, pc, rankPc, useBrain } from "@/components/useBrain";
import type { BrainRow } from "@/lib/brain";
import { cls, fmtPct, fmtPrice } from "@/lib/format";
import { AssetClass, CLASS_LABEL, TICKER_TAPE } from "@/lib/universe";

interface Row {
  symbol: string; name: string; cls: AssetClass; currency: string; price: number; change1d: number | null; change1w: number | null; change1m: number | null;
  change1y: number | null; vol: number; rsi: number | null; score: number; label: string; tone: string; edge: number | null;
  sScore: number; sLabel: string; sTone: string; sAccuracy: number | null; sDirection: string; sProbTarget: number | null;
  techBuy: number; techSell: number; techNeutral: number;
}
interface Scan { rows: Row[]; fearGreed: { value: number; label: string } | null; vix: number | null }
type Horizon = "short" | "long";

const FG: Record<string, string> = { "Extreme Fear": "силен страх", Fear: "страх", Neutral: "неутрално", Greed: "алчност", "Extreme Greed": "силна алчност" };
const GROUP: Record<AssetClass, string> = { stock: "акциите", crypto: "криптовалутите", forex: "валутните двойки", commodity: "суровините", index: "индексите" };
const CLASSES = ["stock", "crypto", "forex", "commodity", "index"] as const;
const sc = (r: Row, h: Horizon) => (h === "short" ? r.sScore : r.score);
const href = (s: string) => `/asset/${encodeURIComponent(s)}`;

function Idea({ r, text, badge, tone, children }: { r: BrainRow; text: string; badge: string; tone: string; children: React.ReactNode }) {
  return (
    <div className="idea">
      <div className="idea-top">
        <Link href={href(r.symbol)}><b>{r.name}</b> <span className="faint num">{fmtPrice(r.price, r.currency)}</span></Link>
        <span className={`badge tone-${tone}`}>{badge}</span>
      </div>
      <p>{text}</p>
      <details><summary>Защо?</summary><ul>{children}</ul></details>
    </div>
  );
}

export default function Today() {
  const state = useBrain(), brain = state.brain;
  const [scan, setScan] = useState<Scan | null>(null);
  const [news, setNews] = useState<News[] | null>(null);
  const [aiNews, setAiNews] = useState<{ good: number; bad: number; count: number } | null>(null);
  const [group, setGroup] = useState<AssetClass>("stock");
  const [tab, setTab] = useState<AssetClass | "all">("all");
  const [horizon, setHorizon] = useState<Horizon>("short");
  const [filter, setFilter] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [today, setToday] = useState("");
  const router = useRouter();

  useEffect(() => {
    setToday(new Date().toLocaleDateString("bg-BG", { weekday: "long", day: "numeric", month: "long" }));
    fetch("/api/scan").then((r) => r.json()).then(setScan).catch(() => {});
    fetch("/api/news").then((r) => r.json()).then((d) => {
      setNews(d.items);
      // Локалният AI чете заглавията на заден план и заменя бързата оценка по думи
      fetch("/api/ai-news").then((r) => r.json()).then((a) => {
        if (!a.model) return;
        const m = new Map<string, number | null>(a.items.map((i: { title: string; effect: number | null }) => [i.title, i.effect]));
        setNews((n) => n && n.map((x) => ({ ...x, sentiment: m.get(x.title) ?? x.sentiment })));
        setAiNews(a);
      }).catch(() => {});
    }).catch(() => setNews([]));
  }, []);

  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (scan?.rows || [])
      .filter((r) => (tab === "all" || r.cls === tab) && (!f || r.name.toLowerCase().includes(f) || r.symbol.toLowerCase().includes(f)))
      .sort((a, b) => sc(b, horizon) - sc(a, horizon));
  }, [scan, tab, horizon, filter]);
  const bySym = useMemo(() => new Map(brain?.rows.map((r) => [r.symbol, r])), [brain]);

  const all = brain?.rows || [];
  const reliable = all.filter((r) => r.m5.reliable || r.m20.reliable);
  const tests = all.filter((r) => !r.m5.reliable && Math.abs(r.m5.diff) >= 0.02).sort((a, b) => Math.abs(b.m5.diff) - Math.abs(a.m5.diff)).slice(0, 3);
  const inGroup = all.filter((r) => r.cls === group);
  const strongest = inGroup.filter((r) => r.above200).sort((a, b) => b.rank - a.rank).slice(0, 4);
  const weakest = inGroup.filter((r) => !r.above200 && r.rank <= 0.35).sort((a, b) => a.rank - b.rank).slice(0, 4);
  const sq = brain?.strength.find((s) => s.cls === group);
  const tape = TICKER_TAPE.map((s) => scan?.rows.find((r) => r.symbol === s)).filter((r): r is Row => !!r);
  const up = all.filter((r) => r.cls === "stock"), breadth = up.length ? up.filter((r) => r.above200).length / up.length : null;
  const visible = showAll ? rows : rows.slice(0, 40);
  const groupTabs = <div className="tabs">{CLASSES.map((c) => <button key={c} className={group === c ? "on" : ""} onClick={() => setGroup(c)}>{CLASS_LABEL[c]}</button>)}</div>;

  return (
    <>
      {tape.length > 0 && (
        <div className="tape"><div className="tape-track">
          {[...tape, ...tape].map((r, i) => <span className="tape-item num" key={i}><b>{r.name}</b> {fmtPrice(r.price, r.currency)} <span className={cls(r.change1d)}>{fmtPct(r.change1d, 2)}</span></span>)}
        </div></div>
      )}
      <main className="shell">
        <section className="today-hero fade-in">
          <div className="eyebrow">Днес{today && ` · ${today}`}</div>
          <h1>Какво искаш <span className="gold-text">да провериш?</span></h1>
          <div className="big-search"><SearchBar /></div>
          <div className="quick">
            {[["TSLA", "Tesla"], ["NVDA", "NVIDIA"], ["BTC-USD", "Bitcoin"], ["ETH-USD", "Ethereum"], ["EURUSD=X", "Евро / долар"], ["GC=F", "Злато"]].map(([s, n]) => <Link key={s} href={href(s)}>{n}</Link>)}
          </div>
        </section>

        <section className="grid g-4" style={{ marginBottom: 28 }}>
          <div className="panel panel-pad"><div className="stat-label"><Tip k="vix">Страх при акциите</Tip></div><div className="stat-value num">{scan?.vix ? scan.vix.toFixed(0) : "—"}</div><div className="stat-sub">{scan?.vix ? (scan.vix < 15 ? "спокойно" : scan.vix < 22 ? "нормално" : scan.vix < 30 ? "нервно" : "паника") : "зарежда…"}</div></div>
          <div className="panel panel-pad"><div className="stat-label"><Tip k="fear">Страх при крипто</Tip></div><div className="stat-value num">{scan?.fearGreed?.value ?? "—"}</div><div className="stat-sub">{scan ? (scan.fearGreed ? FG[scan.fearGreed.label] || scan.fearGreed.label : "няма данни") : "зарежда…"}</div></div>
          <div className="panel panel-pad"><div className="stat-label">Акции в добра форма</div><div className="stat-value num">{breadth === null ? "—" : pc(breadth)}</div><div className="stat-sub">{breadth === null ? "изчислява се…" : "са над средната си цена за 200 дни"}</div></div>
          <div className="panel panel-pad"><div className="stat-label">Новини днес</div><div className="stat-value num">{aiNews?.count ? <><span className="up">{aiNews.good}</span> : <span className="down">{aiNews.bad}</span></> : "—"}</div><div className="stat-sub">{aiNews?.count ? "добри : лоши според AI, понякога греши" : "AI чете заглавията…"}</div></div>
        </section>

        {!brain && (
          <div className="verdict" style={{ marginBottom: 28 }}>
            <h4>{state.error && !state.building ? "Моделът не успя да се обнови" : "Моделът учи…"}</h4>
            <span className="muted">{state.error && !state.building ? `${state.error}. Ще опита отново сам.` : "Чете 10 години история за всеки актив и се проверява с данни, които не е виждал. Първия път отнема около 2 минути."}</span>
          </div>
        )}

        {brain && (
          <>
            <section className="grid g-3 cards">
              <div className="panel panel-pad">
                <h2 className="card-h"><Tip k="reliable">Надеждни сигнали</Tip></h2>
                {reliable.length ? reliable.slice(0, 5).map((r) => {
                  const H = r.m5.reliable ? 5 : 20, m = H === 5 ? r.m5 : r.m20, c = chance(m);
                  return <Idea key={r.symbol} r={r} tone={c.up ? "buy" : "sell"} badge={c.up ? "▲ Нагоре" : "▼ Надолу"} text={`${pc(c.p)} шанс да ${c.up ? "се качи" : "падне"} за ${H} търговски дни. Обичайно е ${pc(c.usual)}.`}>{m.why.map((w) => <li key={w.name}>{w.name}: дърпа {w.push > 0 ? "нагоре" : "надолу"}</li>)}<li>Възможно е да сгреши. Влагай само пари, които можеш да загубиш.</li></Idea>;
                }) : (
                  <div className="none">
                    <div className="none-h">Днес няма</div>
                    <p>Нито един актив няма доказано предимство в момента. Да изчакаш също е добро решение.</p>
                  </div>
                )}
                {tests.length > 0 && (
                  <>
                    <div className="stat-label" style={{ margin: "18px 0 4px" }}><Tip k="test">Само наблюдавам</Tip></div>
                    {tests.map((r) => {
                      const c = chance(r.m5);
                      return <Idea key={r.symbol} r={r} tone="neutral" badge={`Тест ${c.up ? "▲" : "▼"}`} text={`Моделът дава ${pc(c.p)} шанс да ${c.up ? "се качи" : "падне"} за 5 търговски дни (обичайно ${pc(c.usual)}), но това не е доказано.`}>{r.m5.why.map((w) => <li key={w.name}>{w.name}: дърпа {w.push > 0 ? "нагоре" : "надолу"}</li>)}{r.cls === "forex" && <li>Лихвите не са в сметката. При валути като турската лира те могат да изядат печалбата.</li>}{r.earnings && <li>Следващ отчет: {r.earnings}</li>}</Idea>;
                    })}
                  </>
                )}
              </div>

              <div className="panel panel-pad span-2">
                <div className="panel-title" style={{ flexWrap: "wrap" }}><h2 className="card-h" style={{ margin: 0 }}>Силни и слаби за месеци напред</h2>{groupTabs}</div>
                <p className="muted" style={{ margin: "0 0 14px", fontSize: 14 }}>
                  {sq
                    ? sq.supported
                      ? `В миналото най-силните ${CLASS_LABEL[group].toLowerCase()} са се представяли средно с ${((sq.top - sq.avg) * 100).toFixed(1)} пункта на месец по-добре от останалите, но само в ${pc(sq.better)} от месеците. Числото е завишено, защото списъкът е от днес известни имена.`
                      : group === "stock" ? "Най-силните акции не са били по-добри от S&P 500, когато в теста влязат и фирмите, които после са изпаднали. Виж „Стратегия“." : `При ${GROUP[group]} силата досега не е помагала доказано. Гледай я само като ориентир.`
                    : `При ${GROUP[group]} няма достатъчно активи за тест. Гледай класацията само като ориентир.`}
                </p>
                <div className="grid g-2">
                  <div>
                    <div className="stat-label up"><Tip k="strength">Най-силни</Tip></div>
                    {strongest.map((r) => (
                      <Idea key={r.symbol} r={r} tone="buy" badge={`Сила ${rankPc(r.rank)}`} text={`По-силен от ${rankPc(r.rank)} от ${GROUP[r.cls]}. За 1 година: ${fmtPct(r.y1, 0)}.`}>
                        <li>Цената е над средната си за 200 дни.</li><li>Голямата картина: {r.weekly > 0 ? "върви нагоре" : r.weekly < 0 ? "върви надолу" : "без ясна посока"}.</li>
                        <li>Последен месец: {fmtPct(r.m1)}.</li>{r.earnings && <li>Следващ отчет: {r.earnings}</li>}<li>Увереност: ниска.</li>
                      </Idea>
                    ))}
                    {!strongest.length && <p className="muted">В момента няма.</p>}
                  </div>
                  <div>
                    <div className="stat-label down">По-добре внимавай</div>
                    {weakest.map((r) => (
                      <Idea key={r.symbol} r={r} tone="sell" badge={`Сила ${rankPc(r.rank)}`} text={`Сред най-слабите от ${GROUP[r.cls]}. За 1 година: ${fmtPct(r.y1, 0)}.`}>
                        <li>Цената е под средната си за 200 дни.</li><li>Последен месец: {fmtPct(r.m1)}.</li><li>Слабите понякога отскачат рязко. Това не е сигнал за продажба.</li>
                      </Idea>
                    ))}
                    {!weakest.length && <p className="muted">В момента няма.</p>}
                  </div>
                </div>
              </div>
            </section>
            <p className="faint" style={{ fontSize: 13, margin: "14px 0 28px" }}>
              Обновено {new Date(brain.at).toLocaleString("bg-BG", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}{state.building ? " · обновява се…" : ""} · {all.length} актива ·{" "}
              <Link href="/journal" style={{ color: "var(--gold-2)" }}>Виж колко е познавал →</Link>
            </p>
          </>
        )}

        <section className="expert-only" style={{ marginBottom: 28 }}>
          <AIPanel
            title="Обзор на пазара"
            subtitle="Сравнява видовете активи и обобщава надеждните сигнали, силните и слабите."
            buttonLabel="Направи обзор"
            buildPayload={() => ({
              mode: "market",
              scan: scan?.rows.map((r) => ({ s: r.symbol, n: r.name, c: r.cls, score: r.score, ss: r.sScore })),
              gauges: { cryptoFearGreed: scan?.fearGreed, vix: scan?.vix, topHeadlines: news?.slice(0, 15).map((n) => n.title) },
              ideas: {
                reliable: reliable.map((r) => { const m = r.m5.reliable ? r.m5 : r.m20, c = chance(m); return { n: r.name, up: c.up, p: c.p, usual: c.usual, days: r.m5.reliable ? 5 : 20 }; }),
                strong: all.filter((r) => r.cls === "stock" && r.above200).sort((a, b) => b.rank - a.rank).slice(0, 6).map((r) => ({ n: r.name, rank: r.rank, y1: r.y1 })),
                weak: all.filter((r) => r.cls === "stock" && !r.above200).sort((a, b) => a.rank - b.rank).slice(0, 6).map((r) => ({ n: r.name, rank: r.rank, y1: r.y1 })),
              },
            })}
          />
        </section>

        <section className="panel panel-pad expert-only" style={{ marginBottom: 28 }}>
          <div className="panel-title" style={{ flexWrap: "wrap" }}>
            <h2>Всички активи</h2>
            <div className="tabs"><button className={horizon === "short" ? "on" : ""} onClick={() => setHorizon("short")}>Дни</button><button className={horizon === "long" ? "on" : ""} onClick={() => setHorizon("long")}>Месеци</button></div>
            <div className="tabs">{(["all", ...CLASSES] as const).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t === "all" ? "Всички" : CLASS_LABEL[t]}</button>)}</div>
          </div>
          <p className="faint" style={{ fontSize: 13, marginTop: 0 }}>„Индикатори“ е сбор от 20+ индикатора. Той не е доказан и служи само за ориентир. Надежден е само сигналът на модела.</p>
          <div className="field" style={{ marginBottom: 12 }}><input placeholder="Филтрирай по име или символ…" value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
          {!scan ? <div className="skeleton" style={{ height: 420 }} /> : (
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead><tr><th>Актив</th><th className="r">Цена</th><th className="r">1Д</th><th className="r">{horizon === "short" ? "1С" : "1Г"}</th><th>Купи / неутр. / продай</th><th className="r">Индикатори</th><th className="r">Сила</th><th>Модел</th></tr></thead>
                <tbody>
                  {visible.map((r) => {
                    const tot = r.techBuy + r.techSell + r.techNeutral || 1, b = bySym.get(r.symbol), m = b && (horizon === "short" ? b.m5 : b.m20), c = m && chance(m);
                    return (
                      <tr className="row" key={r.symbol} onClick={() => router.push(href(r.symbol))}>
                        <td className="sym-cell"><b>{r.name}</b><span>{r.symbol} · {CLASS_LABEL[r.cls]}</span></td>
                        <td className="r num">{fmtPrice(r.price, r.currency)}</td>
                        <td className={`r num ${cls(r.change1d)}`}>{fmtPct(r.change1d)}</td>
                        <td className={`r num ${cls(horizon === "short" ? r.change1w : r.change1y)}`}>{fmtPct(horizon === "short" ? r.change1w : r.change1y, horizon === "short" ? 1 : 0)}</td>
                        <td>
                          <div className="votebar"><span style={{ width: `${(r.techBuy / tot) * 100}%`, background: "var(--up)" }} /><span style={{ width: `${(r.techNeutral / tot) * 100}%`, background: "rgba(239,227,196,.25)" }} /><span style={{ width: `${(r.techSell / tot) * 100}%`, background: "var(--down)" }} /></div>
                          <div className="faint num" style={{ fontSize: 11, marginTop: 3 }}>{r.techBuy} / {r.techNeutral} / {r.techSell}</div>
                        </td>
                        <td className="r num"><span className="scorebar"><ScoreBar value={sc(r, horizon)} /></span> <b style={{ marginLeft: 8 }}>{sc(r, horizon)}</b></td>
                        <td className="r num">{b ? rankPc(b.rank) : "—"}</td>
                        <td>{m && c ? <span className={`badge tone-${m.reliable ? (c.up ? "buy" : "sell") : "neutral"}`}>{m.reliable ? `${c.up ? "▲" : "▼"} ${pc(c.p)}` : `Няма · ${c.up ? "▲" : "▼"} ${pc(c.p)}`}</span> : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {rows.length > 40 && <div style={{ textAlign: "center", marginTop: 16 }}><button className="btn btn-ghost" onClick={() => setShowAll((s) => !s)}>{showAll ? "Покажи по-малко" : `Покажи всички ${rows.length}`}</button></div>}
            </div>
          )}
        </section>

        <section className="panel panel-pad">
          <div className="panel-title"><h2>Световни новини</h2><span className="hint">зелено: добре · червено: зле · сиво: неутрално</span></div>
          {news === null ? <div className="skeleton" style={{ height: 320 }} /> : <NewsList items={news} />}
        </section>
        <p className="footer">AURUM показва какво се е случвало в миналото и какво е по-вероятно. Не може да познае бъдещето и не е финансов съвет.</p>
      </main>
    </>
  );
}
