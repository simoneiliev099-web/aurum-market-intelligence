"use client";
import { useTr } from "@/components/Lang";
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
  const tr = useTr();
  return (
    <div className="idea">
      <div className="idea-top">
        <Link href={href(r.symbol)}><b>{tr(r.name)}</b> <span className="faint num">{fmtPrice(r.price, r.currency)}</span></Link>
        <span className={`badge tone-${tone}`}>{badge}</span>
      </div>
      <p>{text}</p>
      <details><summary>{tr("Защо?")}</summary><ul>{children}</ul></details>
    </div>
  );
}

export default function Today() {
  const tr = useTr();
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
    setToday(new Date().toLocaleDateString(tr("bg-BG"), { weekday: "long", day: "numeric", month: "long" }));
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
      .filter((r) => (tab === "all" || r.cls === tab) && (!f || tr(r.name).toLowerCase().includes(f) || r.name.toLowerCase().includes(f) || r.symbol.toLowerCase().includes(f)))
      .sort((a, b) => sc(b, horizon) - sc(a, horizon));
  }, [scan, tab, horizon, filter, tr]);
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
  const groupTabs = <div className="tabs">{CLASSES.map((c) => <button key={c} className={group === c ? "on" : ""} onClick={() => setGroup(c)}>{tr(CLASS_LABEL[c])}</button>)}</div>;

  return (
    <>
      {tape.length > 0 && (
        <div className="tape"><div className="tape-track">
          {[...tape, ...tape].map((r, i) => <span className="tape-item num" key={i}><b>{tr(r.name)}</b> {fmtPrice(r.price, r.currency)} <span className={cls(r.change1d)}>{fmtPct(r.change1d, 2)}</span></span>)}
        </div></div>
      )}
      <main className="shell">
        <section className="today-hero fade-in">
          <div className="eyebrow">{tr("Днес")}{today && ` · ${today}`}</div>
          <h1>{tr("Какво искаш ")}<span className="gold-text">{tr("да провериш?")}</span></h1>
          <div className="big-search"><SearchBar /></div>
          <div className="quick">
            {[["TSLA", "Tesla"], ["NVDA", "NVIDIA"], ["BTC-USD", "Bitcoin"], ["ETH-USD", "Ethereum"], ["EURUSD=X", tr("Евро / долар")], ["GC=F", tr("Злато")]].map(([s, n]) => <Link key={s} href={href(s)}>{n}</Link>)}
          </div>
        </section>

        <section className="grid g-4" style={{ marginBottom: 28 }}>
          <div className="panel panel-pad"><div className="stat-label"><Tip k="vix">{tr("Страх при акциите")}</Tip></div><div className="stat-value num">{scan?.vix ? scan.vix.toFixed(0) : "—"}</div><div className="stat-sub">{scan?.vix ? (scan.vix < 15 ? tr("спокойно") : scan.vix < 22 ? tr("нормално") : scan.vix < 30 ? tr("нервно") : tr("паника")) : tr("зарежда…")}</div></div>
          <div className="panel panel-pad"><div className="stat-label"><Tip k="fear">{tr("Страх при крипто")}</Tip></div><div className="stat-value num">{scan?.fearGreed?.value ?? "—"}</div><div className="stat-sub">{scan ? (scan.fearGreed ? tr(FG[scan.fearGreed.label] || scan.fearGreed.label) : tr("няма данни")) : tr("зарежда…")}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Акции в добра форма")}</div><div className="stat-value num">{breadth === null ? "—" : pc(breadth)}</div><div className="stat-sub">{breadth === null ? tr("изчислява се…") : tr("са над средната си цена за 200 дни")}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Новини днес")}</div><div className="stat-value num">{aiNews?.count ? <><span className="up">{aiNews.good}</span> : <span className="down">{aiNews.bad}</span></> : "—"}</div><div className="stat-sub">{aiNews?.count ? tr("добри : лоши според AI, понякога греши") : tr("AI чете заглавията…")}</div></div>
        </section>

        {!brain && (
          <div className="verdict" style={{ marginBottom: 28 }}>
            <h4>{state.error && !state.building ? tr("Моделът не успя да се обнови") : tr("Моделът учи…")}</h4>
            <span className="muted">{state.error && !state.building ? tr`${tr(state.error)}. Ще опита отново сам.` : tr("Чете 10 години история за всеки актив и се проверява с данни, които не е виждал. Първия път отнема около 2 минути.")}</span>
          </div>
        )}

        {brain && (
          <>
            <section className="grid g-3 cards">
              <div className="panel panel-pad">
                <h2 className="card-h"><Tip k="reliable">{tr("Надеждни сигнали")}</Tip></h2>
                {reliable.length ? reliable.slice(0, 5).map((r) => {
                  const H = r.m5.reliable ? 5 : 20, m = H === 5 ? r.m5 : r.m20, c = chance(m);
                  return <Idea key={r.symbol} r={r} tone={c.up ? "buy" : "sell"} badge={c.up ? tr("▲ Нагоре") : tr("▼ Надолу")} text={tr`${pc(c.p)} шанс да ${c.up ? tr("се качи") : tr("падне")} за ${H} търговски дни. Обичайно е ${pc(c.usual)}.`}>{m.why.map((w) => <li key={w.name}>{tr(w.name)}{tr(": дърпа ")}{w.push > 0 ? tr("нагоре") : tr("надолу")}</li>)}<li>{tr("Възможно е да сгреши. Влагай само пари, които можеш да загубиш.")}</li></Idea>;
                }) : (
                  <div className="none">
                    <div className="none-h">{tr("Днес няма")}</div>
                    <p>{tr("Нито един актив няма доказано предимство в момента. Да изчакаш също е добро решение.")}</p>
                  </div>
                )}
                {tests.length > 0 && (
                  <>
                    <div className="stat-label" style={{ margin: "18px 0 4px" }}><Tip k="test">{tr("Само наблюдавам")}</Tip></div>
                    {tests.map((r) => {
                      const c = chance(r.m5);
                      return <Idea key={r.symbol} r={r} tone="neutral" badge={tr`Тест ${c.up ? "▲" : "▼"}`} text={tr`Моделът дава ${pc(c.p)} шанс да ${c.up ? tr("се качи") : tr("падне")} за 5 търговски дни (обичайно ${pc(c.usual)}), но това не е доказано.`}>{r.m5.why.map((w) => <li key={w.name}>{tr(w.name)}{tr(": дърпа ")}{w.push > 0 ? tr("нагоре") : tr("надолу")}</li>)}{r.cls === "forex" && <li>{tr("Лихвите не са в сметката. При валути като турската лира те могат да изядат печалбата.")}</li>}{r.earnings && <li>{tr("Следващ отчет: ")}{r.earnings}</li>}</Idea>;
                    })}
                  </>
                )}
              </div>

              <div className="panel panel-pad span-2">
                <div className="panel-title" style={{ flexWrap: "wrap" }}><h2 className="card-h" style={{ margin: 0 }}>{tr("Силни и слаби за месеци напред")}</h2>{groupTabs}</div>
                <p className="muted" style={{ margin: "0 0 14px", fontSize: 14 }}>
                  {sq
                    ? sq.supported
                      ? tr`В миналото най-силните ${tr(CLASS_LABEL[group]).toLowerCase()} са се представяли средно с ${((sq.top - sq.avg) * 100).toFixed(1)} пункта на месец по-добре от останалите, но само в ${pc(sq.better)} от месеците. Числото е завишено, защото списъкът е от днес известни имена.`
                      : group === "stock" ? tr("Най-силните акции не са били по-добри от S&P 500, когато в теста влязат и фирмите, които после са изпаднали. Виж „Стратегия“.") : tr`При ${tr(GROUP[group])} силата досега не е помагала доказано. Гледай я само като ориентир.`
                    : tr`При ${tr(GROUP[group])} няма достатъчно активи за тест. Гледай класацията само като ориентир.`}
                </p>
                <div className="grid g-2">
                  <div>
                    <div className="stat-label up"><Tip k="strength">{tr("Най-силни")}</Tip></div>
                    {strongest.map((r) => (
                      <Idea key={r.symbol} r={r} tone="buy" badge={tr`Сила ${rankPc(r.rank)}`} text={tr`По-силен от ${rankPc(r.rank)} от ${tr(GROUP[r.cls])}. За 1 година: ${fmtPct(r.y1, 0)}.`}>
                        <li>{tr("Цената е над средната си за 200 дни.")}</li><li>{tr("Голямата картина: ")}{r.weekly > 0 ? tr("върви нагоре") : r.weekly < 0 ? tr("върви надолу") : tr("без ясна посока")}.</li>
                        <li>{tr("Последен месец: ")}{fmtPct(r.m1)}.</li>{r.earnings && <li>{tr("Следващ отчет: ")}{r.earnings}</li>}<li>{tr("Увереност: ниска.")}</li>
                      </Idea>
                    ))}
                    {!strongest.length && <p className="muted">{tr("В момента няма.")}</p>}
                  </div>
                  <div>
                    <div className="stat-label down">{tr("По-добре внимавай")}</div>
                    {weakest.map((r) => (
                      <Idea key={r.symbol} r={r} tone="sell" badge={tr`Сила ${rankPc(r.rank)}`} text={tr`Сред най-слабите от ${tr(GROUP[r.cls])}. За 1 година: ${fmtPct(r.y1, 0)}.`}>
                        <li>{tr("Цената е под средната си за 200 дни.")}</li><li>{tr("Последен месец: ")}{fmtPct(r.m1)}.</li><li>{tr("Слабите понякога отскачат рязко. Това не е сигнал за продажба.")}</li>
                      </Idea>
                    ))}
                    {!weakest.length && <p className="muted">{tr("В момента няма.")}</p>}
                  </div>
                </div>
              </div>
            </section>
            <p className="faint" style={{ fontSize: 13, margin: "14px 0 28px" }}>
              {tr("Обновено ")}{new Date(brain.at).toLocaleString(tr("bg-BG"), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}{state.building ? tr(" · обновява се…") : ""} · {all.length} {tr(" актива ·")}{" "}
              <Link href="/journal" style={{ color: "var(--gold-2)" }}>{tr("Виж колко е познавал →")}</Link>
            </p>
          </>
        )}

        <section className="expert-only" style={{ marginBottom: 28 }}>
          <AIPanel
            title={tr("Обзор на пазара")}
            subtitle={tr("Сравнява видовете активи и обобщава надеждните сигнали, силните и слабите.")}
            buttonLabel={tr("Направи обзор")}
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
            <h2>{tr("Всички активи")}</h2>
            <div className="tabs"><button className={horizon === "short" ? "on" : ""} onClick={() => setHorizon("short")}>{tr("Дни")}</button><button className={horizon === "long" ? "on" : ""} onClick={() => setHorizon("long")}>{tr("Месеци")}</button></div>
            <div className="tabs">{(["all", ...CLASSES] as const).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t === "all" ? tr("Всички") : tr(CLASS_LABEL[t])}</button>)}</div>
          </div>
          <p className="faint" style={{ fontSize: 13, marginTop: 0 }}>{tr("„Индикатори“ е сбор от 20+ индикатора. Той не е доказан и служи само за ориентир. Надежден е само сигналът на модела.")}</p>
          <div className="field" style={{ marginBottom: 12 }}><input placeholder={tr("Филтрирай по име или символ…")} value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
          {!scan ? <div className="skeleton" style={{ height: 420 }} /> : (
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead><tr><th>{tr("Актив")}</th><th className="r">{tr("Цена")}</th><th className="r">{tr("1Д")}</th><th className="r">{horizon === "short" ? tr("1С") : tr("1Г")}</th><th>{tr("Купи / неутр. / продай")}</th><th className="r">{tr("Индикатори")}</th><th className="r">{tr("Сила")}</th><th>{tr("Модел")}</th></tr></thead>
                <tbody>
                  {visible.map((r) => {
                    const tot = r.techBuy + r.techSell + r.techNeutral || 1, b = bySym.get(r.symbol), m = b && (horizon === "short" ? b.m5 : b.m20), c = m && chance(m);
                    return (
                      <tr className="row" key={r.symbol} onClick={() => router.push(href(r.symbol))}>
                        <td className="sym-cell"><b>{tr(r.name)}</b><span>{r.symbol} · {tr(CLASS_LABEL[r.cls])}</span></td>
                        <td className="r num">{fmtPrice(r.price, r.currency)}</td>
                        <td className={`r num ${cls(r.change1d)}`}>{fmtPct(r.change1d)}</td>
                        <td className={`r num ${cls(horizon === "short" ? r.change1w : r.change1y)}`}>{fmtPct(horizon === "short" ? r.change1w : r.change1y, horizon === "short" ? 1 : 0)}</td>
                        <td>
                          <div className="votebar"><span style={{ width: `${(r.techBuy / tot) * 100}%`, background: "var(--up)" }} /><span style={{ width: `${(r.techNeutral / tot) * 100}%`, background: "rgba(239,227,196,.25)" }} /><span style={{ width: `${(r.techSell / tot) * 100}%`, background: "var(--down)" }} /></div>
                          <div className="faint num" style={{ fontSize: 11, marginTop: 3 }}>{r.techBuy} / {r.techNeutral} / {r.techSell}</div>
                        </td>
                        <td className="r num"><span className="scorebar"><ScoreBar value={sc(r, horizon)} /></span> <b style={{ marginLeft: 8 }}>{sc(r, horizon)}</b></td>
                        <td className="r num">{b ? rankPc(b.rank) : "—"}</td>
                        <td>{m && c ? <span className={`badge tone-${m.reliable ? (c.up ? "buy" : "sell") : "neutral"}`}>{m.reliable ? `${c.up ? "▲" : "▼"} ${pc(c.p)}` : tr`Няма · ${c.up ? "▲" : "▼"} ${pc(c.p)}`}</span> : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {rows.length > 40 && <div style={{ textAlign: "center", marginTop: 16 }}><button className="btn btn-ghost" onClick={() => setShowAll((s) => !s)}>{showAll ? tr("Покажи по-малко") : tr`Покажи всички ${rows.length}`}</button></div>}
            </div>
          )}
        </section>

        <section className="panel panel-pad">
          <div className="panel-title"><h2>{tr("Световни новини")}</h2><span className="hint">{tr("зелено: добре · червено: зле · сиво: неутрално")}</span></div>
          {news === null ? <div className="skeleton" style={{ height: 320 }} /> : <NewsList items={news} />}
        </section>
        <p className="footer">{tr("AURUM показва какво се е случвало в миналото и какво е по-вероятно. Не може да познае бъдещето и не е финансов съвет.")}</p>
      </main>
    </>
  );
}
