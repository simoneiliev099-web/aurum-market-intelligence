"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useState } from "react";
import type { Extras } from "@/lib/extras";
import type { AssetModel, BrainRow, ClassQuality } from "@/lib/brain";
import { AssetClass, CLASS_LABEL } from "@/lib/universe";
import { fmtPct } from "@/lib/format";
import Tip from "./Tip";
import { BrainState, chance, pc, rankPc } from "./useBrain";

const date = (d: string | number, loc: string) => new Date(d).toLocaleDateString(loc, { day: "numeric", month: "long" });
const when = (t: number, loc: string) => new Date(t).toLocaleString(loc, { weekday: "short", hour: "2-digit", minute: "2-digit" });

function Outlook({ title, days, m, q, tip }: { title: string; days: string; m: AssetModel; q?: ClassQuality; tip: "short" | "long" }) {
  const tr = useTr();
  const c = chance(m);
  return (
    <div className="say">
      <div className="stat-label"><Tip k={tip}>{title}</Tip></div>
      <div className={`say-head ${m.reliable ? (c.up ? "up" : "down") : ""}`}>{m.reliable ? (c.up ? tr("▲ По-вероятно нагоре") : tr("▼ По-вероятно надолу")) : tr("Няма надежден сигнал")}</div>
      <p>
        {Math.abs(m.diff) < 0.01
          ? tr`Моделът не вижда разлика от обичайното за ${days}.`
          : tr`Моделът дава ${pc(c.p)} шанс цената да ${c.up ? tr("се качи") : tr("падне")} за ${days}. Обичайно е ${pc(c.usual)}.${m.reliable ? "" : tr(" Тази разлика не е доказана, затова не разчитай на нея.")}`}
      </p>
      <details>
        <summary>{tr("Защо?")}</summary>
        <ul>
          {m.why.filter((w) => Math.abs(w.push) > 0.002).map((w) => <li key={w.name}>{tr(w.name)}{tr(": дърпа ")}<span className={w.push > 0 ? "up" : "down"}>{w.push > 0 ? tr("нагоре") : tr("надолу")}</span></li>)}
          {m.acc !== null && m.exp !== null && <li><Tip k="accuracy">{tr("В честния тест тук е познал ")}{pc(m.acc, 1)}{tr(". Без модел би било ")}{pc(m.exp, 1)}.</Tip></li>}
          {m.lo !== null && m.hi !== null && <li className="expert-only">{tr("Интервал 95%: ")}{pc(m.lo)} {tr(" до ")}{pc(m.hi)} {tr(" · печалби : загуби ")}{m.pf?.toFixed(2) ?? "—"}</li>}
          {q?.strong && <li>{tr("Силните сигнали при ")}{tr(CLASS_LABEL[q.cls]).toLowerCase()}: {q.strong.edge >= 0 ? "+" : ""}{(q.strong.edge * 100).toFixed(1)} {tr(" пункта спрямо обичайното, ")}{q.proven ? tr("доказано в теста") : tr("но това може да е случайност")}.</li>}
        </ul>
      </details>
    </div>
  );
}

export default function AssetVerdict({ symbol, cls, state, row }: { symbol: string; cls: AssetClass; state: BrainState; row: BrainRow | null }) {
  const tr = useTr();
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
    facts.push(<><Tip k="strength">{tr("Сила спрямо останалите")}</Tip><b>{tr("по-силен от ")}{rankPc(row.rank)}</b></>);
    facts.push(<><Tip k="weekly">{tr("Голямата картина")}</Tip><b className={row.weekly > 0 ? "up" : row.weekly < 0 ? "down" : ""}>{row.weekly > 0 ? tr("върви нагоре") : row.weekly < 0 ? tr("върви надолу") : tr("без ясна посока")}</b></>);
    facts.push(<><Tip k="adx">{tr("Ясна посока сега")}</Tip><b>{row.trend ? tr("да") : tr("не")} (ADX {row.adx.toFixed(0)})</b></>);
  }
  if (x?.earnings) facts.push(<><Tip k="earnings">{tr("Следващ отчет (прогноза)")}</Tip><b>{date(x.earnings, tr("bg-BG"))}</b></>);
  if (x?.value?.pe) facts.push(<><Tip k="pe">{tr("P/E за последната година")}</Tip><b>{x.value.pe.toFixed(0)}{x.value.forwardPe ? tr` (очаквано ${x.value.forwardPe.toFixed(0)})` : ""}</b></>);
  if (x?.carry) facts.push(<><Tip k="carry">{tr("Лихви ")}{x.carry.base} / {x.carry.quote}</Tip><b>{x.carry.baseRate}% / {x.carry.quoteRate}%</b></>);
  if (x?.futures) {
    facts.push(<><Tip k="funding">{tr("Такса при фючърсите")}</Tip><b>{fmtPct(x.futures.fundingYear, 1)} {tr(" годишно")}</b></>);
    if (x.futures.openInterest7d !== null) facts.push(<><Tip k="oi">{tr("Отворени залози, 7 дни")}</Tip><b>{fmtPct(x.futures.openInterest7d, 1)}</b></>);
    if (x.futures.buyShare !== null) facts.push(<><span>{tr("Агресивни покупки, 7 дни")}</span><b>{pc(x.futures.buyShare)} {tr(" от оборота")}</b></>);
  }

  return (
    <div className="panel panel-pad">
      <div className="panel-title"><h3>{tr("Накратко")}</h3></div>
      {!row && (
        <p className="muted">
          {!b ? (state.error && !state.building ? tr`Моделът не успя да се обнови: ${tr(state.error)}` : tr("Моделът учи от 10 години история. Първия път отнема около 2 минути…"))
            : b.shortHistory.includes(symbol) ? tr("Този актив е твърде нов. Няма достатъчно история за честен тест.")
            : tr("Този актив не е в списъка, по който учи моделът. Виждаш цената, графиката и новините.")}
        </p>
      )}
      {soon !== null && soon <= 7 && <div className="warn-box">{tr("⚠ Отчет ")}{soon <= 0 ? tr("днес") : tr`след ${soon} ${soon === 1 ? tr("ден") : tr("дни")}`}{tr(". Цената може рязко да скочи или да падне. По-добре не започвай краткосрочна сделка сега.")}</div>}
      {row && (
        <>
          <Outlook title={tr("Следващите дни")} days={tr("5 търговски дни")} m={row.m5} q={q(5)} tip="short" />
          <Outlook title={tr("Следващият месец")} days={tr("20 търговски дни")} m={row.m20} q={q(20)} tip="long" />
        </>
      )}
      {facts.length > 0 && <div className="facts">{facts.map((f, i) => <div key={i}>{f}</div>)}</div>}
      {!!x?.events?.length && (
        <details className="events" open={cls === "forex"}>
          <summary>{tr("Важни новини до 3 дни (")}{x.events.length})</summary>
          <ul>{x.events.map((e, i) => <li key={i}>{when(e.at, tr("bg-BG"))} · {e.currency} · {tr(e.title)}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
