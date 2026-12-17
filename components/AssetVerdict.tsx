"use client";
import { useEffect, useState } from "react";
import type { Extras } from "@/lib/extras";
import type { AssetModel, BrainRow, ClassQuality } from "@/lib/brain";
import { AssetClass, CLASS_LABEL } from "@/lib/universe";
import { fmtPct } from "@/lib/format";
import Tip from "./Tip";
import { BrainState, chance, pc, rankPc } from "./useBrain";

const date = (d: string | number) => new Date(d).toLocaleDateString("bg-BG", { day: "numeric", month: "long" });
const when = (t: number) => new Date(t).toLocaleString("bg-BG", { weekday: "short", hour: "2-digit", minute: "2-digit" });

function Outlook({ title, days, m, q, tip }: { title: string; days: string; m: AssetModel; q?: ClassQuality; tip: "short" | "long" }) {
  const c = chance(m);
  return (
    <div className="say">
      <div className="stat-label"><Tip k={tip}>{title}</Tip></div>
      <div className={`say-head ${m.reliable ? (c.up ? "up" : "down") : ""}`}>{m.reliable ? (c.up ? "▲ По-вероятно нагоре" : "▼ По-вероятно надолу") : "Няма надежден сигнал"}</div>
      <p>
        {Math.abs(m.diff) < 0.01
          ? `Моделът не вижда разлика от обичайното за ${days}.`
          : `Моделът дава ${pc(c.p)} шанс цената да ${c.up ? "се качи" : "падне"} за ${days}. Обичайно е ${pc(c.usual)}.${m.reliable ? "" : " Тази разлика не е доказана, затова не разчитай на нея."}`}
      </p>
      <details>
        <summary>Защо?</summary>
        <ul>
          {m.why.filter((w) => Math.abs(w.push) > 0.002).map((w) => <li key={w.name}>{w.name}: дърпа <span className={w.push > 0 ? "up" : "down"}>{w.push > 0 ? "нагоре" : "надолу"}</span></li>)}
          {m.acc !== null && m.exp !== null && <li><Tip k="accuracy">В честния тест тук е познал {pc(m.acc, 1)}. Без модел би било {pc(m.exp, 1)}.</Tip></li>}
          {m.lo !== null && m.hi !== null && <li className="expert-only">Интервал 95%: {pc(m.lo)} до {pc(m.hi)} · печалби : загуби {m.pf?.toFixed(2) ?? "—"}</li>}
          {q?.strong && <li>Силните сигнали при {CLASS_LABEL[q.cls].toLowerCase()}: {q.strong.edge >= 0 ? "+" : ""}{(q.strong.edge * 100).toFixed(1)} пункта спрямо обичайното, {q.proven ? "доказано в теста" : "но това може да е случайност"}.</li>}
        </ul>
      </details>
    </div>
  );
}

export default function AssetVerdict({ symbol, cls, state, row }: { symbol: string; cls: AssetClass; state: BrainState; row: BrainRow | null }) {
  const [x, setX] = useState<Extras | null>(null);
  useEffect(() => {
    let on = true;
    setX(null);
    fetch(`/api/extras/${encodeURIComponent(symbol)}`).then((r) => r.json()).then((d) => on && setX(d)).catch(() => {});
    return () => { on = false; };
  }, [symbol]);

  const b = state.brain, q = (h: number) => b?.quality.find((z) => z.cls === cls && z.horizon === h);
  const soon = x?.earnings ? Math.ceil((Date.parse(x.earnings) - Date.now()) / 864e5) : null;
  const facts: React.ReactNode[] = [];
  if (row) {
    facts.push(<><Tip k="strength">Сила спрямо останалите</Tip><b>по-силен от {rankPc(row.rank)}</b></>);
    facts.push(<><Tip k="weekly">Голямата картина</Tip><b className={row.weekly > 0 ? "up" : row.weekly < 0 ? "down" : ""}>{row.weekly > 0 ? "върви нагоре" : row.weekly < 0 ? "върви надолу" : "без ясна посока"}</b></>);
    facts.push(<><Tip k="adx">Ясна посока сега</Tip><b>{row.trend ? "да" : "не"} (ADX {row.adx.toFixed(0)})</b></>);
  }
  if (x?.earnings) facts.push(<><Tip k="earnings">Следващ отчет (прогноза)</Tip><b>{date(x.earnings)}</b></>);
  if (x?.value?.pe) facts.push(<><Tip k="pe">P/E за последната година</Tip><b>{x.value.pe.toFixed(0)}{x.value.forwardPe ? ` (очаквано ${x.value.forwardPe.toFixed(0)})` : ""}</b></>);
  if (x?.carry) facts.push(<><Tip k="carry">Лихви {x.carry.base} / {x.carry.quote}</Tip><b>{x.carry.baseRate}% / {x.carry.quoteRate}%</b></>);
  if (x?.futures) {
    facts.push(<><Tip k="funding">Такса при фючърсите</Tip><b>{fmtPct(x.futures.fundingYear, 1)} годишно</b></>);
    if (x.futures.openInterest7d !== null) facts.push(<><Tip k="oi">Отворени залози, 7 дни</Tip><b>{fmtPct(x.futures.openInterest7d, 1)}</b></>);
    if (x.futures.buyShare !== null) facts.push(<><span>Агресивни покупки, 7 дни</span><b>{pc(x.futures.buyShare)} от оборота</b></>);
  }

  return (
    <div className="panel panel-pad">
      <div className="panel-title"><h3>Накратко</h3></div>
      {!row && (
        <p className="muted">
          {!b ? (state.error && !state.building ? `Моделът не успя да се обнови: ${state.error}` : "Моделът учи от 10 години история. Първия път отнема около 2 минути…")
            : b.shortHistory.includes(symbol) ? "Този актив е твърде нов. Няма достатъчно история за честен тест."
            : "Този актив не е в списъка, по който учи моделът. Виждаш цената, графиката и новините."}
        </p>
      )}
      {soon !== null && soon <= 7 && <div className="warn-box">⚠ Отчет {soon <= 0 ? "днес" : `след ${soon} ${soon === 1 ? "ден" : "дни"}`}. Цената може рязко да скочи или да падне. По-добре не започвай краткосрочна сделка сега.</div>}
      {row && (
        <>
          <Outlook title="Следващите дни" days="5 търговски дни" m={row.m5} q={q(5)} tip="short" />
          <Outlook title="Следващият месец" days="20 търговски дни" m={row.m20} q={q(20)} tip="long" />
        </>
      )}
      {facts.length > 0 && <div className="facts">{facts.map((f, i) => <div key={i}>{f}</div>)}</div>}
      {!!x?.events?.length && (
        <details className="events" open={cls === "forex"}>
          <summary>Важни новини до 3 дни ({x.events.length})</summary>
          <ul>{x.events.map((e, i) => <li key={i}>{when(e.at)} · {e.currency} · {e.title}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
