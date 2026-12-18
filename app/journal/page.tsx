"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useState } from "react";
import Link from "next/link";
import Tip from "@/components/Tip";
import { pc, useBrain } from "@/components/useBrain";
import type { Quality } from "@/lib/brain";
import { cls, fmtPct } from "@/lib/format";
import type { Entry, Journal, Kind } from "@/lib/journal";
import { CLASS_LABEL } from "@/lib/universe";
import SafetyBadge from "@/components/SafetyBadge";
import { holdName } from "@/lib/safety";

/** Филтър по срок. */
const TERMS = { all: "Всички срокове", day: "За деня", five: "5 дни", long: "1 месец и повече" } as const;
type Term = keyof typeof TERMS;
const inTerm = (h: number, t: Term) => t === "all" || (t === "day" ? h === 1 : t === "five" ? h === 5 : h >= 20);

const KIND: Record<Kind, { t: string; s: string }> = {
  reliable: { t: "Надеждни сигнали", s: "Само с доказано предимство" },
  test: { t: "Тестови сигнали", s: "Наблюдаваме ги, не са за истински пари" },
  strength: { t: "Най-силни акции", s: "Нови всяка седмица за 1 месец и всеки месец за 2 месеца до 2 години" },
};
const day = (d: number | null, loc: string) => (d ? new Date(d * 864e5).toLocaleDateString(loc, { day: "numeric", month: "short" }) : "—");
const pts = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}`;
function Edge({ q }: { q: Quality | null }) {
  const tr = useTr();
  return q ? <><b className={cls(q.edge)}>{pts(q.edge)}</b> <span className="faint">({pts(q.lo)} {tr(" до ")}{pts(q.hi)})</span></> : <span className="faint">{tr("малко случаи")}</span>;
}

/** Сбор на резултатите на приключилите сигнали, по дата на приключване. */
function Curve({ list }: { list: Entry[] }) {
  const tr = useTr();
  const c = list.filter((e) => e.closed && e.ret !== null).sort((a, b) => a.exitDay! - b.exitDay!);
  if (c.length < 5) return <p className="muted" style={{ fontSize: 14 }}>{tr("Графиката ще се появи след първите 5 приключили сигнала.")}</p>;
  let s = 0;
  const v = [0, ...c.map((e) => (s += e.ret!))], lo = Math.min(...v), hi = Math.max(...v), y = (x: number) => 110 - ((x - lo) / (hi - lo || 1)) * 100;
  return (
    <svg viewBox="0 0 600 120" style={{ width: "100%" }} role="img" aria-label={tr`Сбор от резултатите: ${pts(s)} процента`}>
      <line x1="0" x2="600" y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.15)" strokeDasharray="4 4" />
      <polyline fill="none" stroke="#d4af37" strokeWidth="2" points={v.map((x, i) => `${(i / (v.length - 1)) * 600},${y(x)}`).join(" ")} />
    </svg>
  );
}

export default function JournalPage() {
  const tr = useTr();
  const { brain } = useBrain();
  const [j, setJ] = useState<Journal | null>(null);
  const [kind, setKind] = useState<Kind | "all">("all"), [term, setTerm] = useState<Term>("all");
  const at = brain?.at;
  useEffect(() => { fetch("/api/journal").then((r) => r.json()).then(setJ).catch(() => {}); }, [at]);
  const list = (j?.entries || []).filter((e) => (kind === "all" || e.kind === kind) && inTerm(e.horizon, term));

  return (
    <main className="shell fade-in">
      <section className="today-hero" style={{ textAlign: "left", paddingBottom: 20 }}>
        <div className="eyebrow">{tr("Дневник")}</div>
        <h1>{tr("Колко ")}<span className="gold-text">{tr("познава наистина?")}</span></h1>
        <p className="muted" style={{ maxWidth: 680 }}>{tr("Всеки ден записваме какво казва моделът, преди да знаем какво ще стане. После проверяваме. Грешките също остават тук. Записва се само когато приложението е пуснато.")}</p>
      </section>

      <section className="grid g-3" style={{ marginBottom: 28 }}>
        {(j?.summary || []).map((s) => (
          <div className="panel panel-pad" key={s.kind}>
            <div className="stat-label">{tr(KIND[s.kind].t)}</div>
            <div className="stat-value num">{s.closed ? tr`${s.right} от ${s.closed}` : tr("още няма")}</div>
            <div className="stat-sub">{s.closed ? tr`на печалба · средно ${fmtPct(s.avg)} на сигнал` : s.open ? tr`${s.open} чакат резултат` : tr(KIND[s.kind].s)}</div>
            {s.vsMarket !== null && <div className="stat-sub">{tr("спрямо S&P 500 (покупки на акции): ")}{fmtPct(s.vsMarket)}</div>}
            {s.closed > 0 && s.closed < 50 && <div className="stat-sub faint">{tr("Още е рано за извод. Нужни са поне 50.")}</div>}
          </div>
        ))}
        {!j && [0, 1, 2].map((i) => <div key={i} className="panel skeleton" style={{ height: 130 }} />)}
      </section>

      <section className="panel panel-pad" style={{ marginBottom: 28 }}>
        <div className="panel-title" style={{ flexWrap: "wrap" }}>
          <h2>{tr("Записани сигнали")}</h2>
          <div className="tabs">{(["all", "reliable", "test", "strength"] as const).map((k) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "all" ? tr("Всички") : tr(KIND[k].t)}</button>)}</div>
          <div className="tabs">{(Object.keys(TERMS) as Term[]).map((k) => <button key={k} className={term === k ? "on" : ""} onClick={() => setTerm(k)}>{tr(TERMS[k])}</button>)}</div>
        </div>
        <Curve list={list} />
        {!list.length ? <p className="muted">{tr("Тук още няма записи.")}</p> : (
          <div className="scroll" style={{ overflowX: "auto" }}>
            <table className="table">
              <thead><tr><th>{tr("Дата")}</th><th>{tr("Актив")}</th><th>{tr("Очакване")}</th><th>{tr("Вид")}</th><th>{tr("Срок")}</th><th className="r">{tr("Дни")}</th><th className="r"><Tip k="costs">{tr("Резултат")}</Tip></th><th>{tr("Състояние")}</th></tr></thead>
              <tbody>
                {list.slice(0, 300).map((e) => (
                  <tr key={e.id}>
                    <td className="num">{day(e.signalDay, tr("bg-BG"))}</td>
                    <td className="sym-cell"><Link href={`/asset/${encodeURIComponent(e.symbol)}`}><b>{tr(e.name)}</b></Link><span>{tr(CLASS_LABEL[e.cls])}</span></td>
                    <td className={e.dir > 0 ? "up" : "down"}>{e.dir > 0 ? tr("▲ нагоре") : tr("▼ надолу")}</td>
                    <td><SafetyBadge kind={e.kind} /> <span className="faint" style={{ fontSize: 12 }}>{tr(KIND[e.kind].t)}</span></td>
                    <td>{tr(holdName(e.horizon))}</td>
                    <td className="r num">{e.barsHeld} / {e.horizon}</td>
                    <td className={`r num ${cls(e.ret)}`}>{e.ret === null ? "—" : fmtPct(e.ret)}</td>
                    <td>{e.closed ? (e.ret! > 0 ? tr("✓ позна") : tr("✗ сгреши")) : e.entryDay ? tr("тече") : tr("чака отваряне")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel panel-pad">
        <div className="panel-title"><h2>{tr("Честният тест")}</h2></div>
        <p className="muted" style={{ marginTop: 0 }}>{tr("Моделът учи само от миналото и познава месеците след това, от юни 2019 г. досега. Числата показват с колко пункта е познавал повече или по-малко от обичайното. Ако интервалът в скобите минава през 0, резултатът може да е случаен.")}</p>
        {!brain ? <div className="skeleton" style={{ height: 200 }} /> : (
          <>
            <div style={{ overflowX: "auto" }}>
              <table className="table num">
                <thead><tr><th>{tr("Вид")}</th><th>{tr("Напред")}</th><th>{tr("Всички дни")}</th><th>{tr("Силни сигнали")}</th><th className="expert-only">{tr("С филтър за режима")}</th><th className="expert-only">{tr("Брой силни")}</th><th className="expert-only">{tr("Най-лош месец")}</th><th>{tr("Извод")}</th></tr></thead>
                <tbody>
                  {brain.quality.map((q) => (
                    <tr key={q.cls + q.horizon}>
                      <td>{tr(CLASS_LABEL[q.cls])}</td><td>{tr(holdName(q.horizon))}</td><td><Edge q={q.all} /></td><td><Edge q={q.strong} /></td>
                      <td className="expert-only"><Edge q={q.filtered} /></td><td className="expert-only">{q.strong?.n ?? "—"}</td>
                      <td className="expert-only">{q.strong?.worst ? `${q.strong.worst}: ${pts(q.strong.worstEdge)}` : "—"}</td>
                      <td><span className={`badge tone-${q.proven ? "buy" : "neutral"}`}>{q.proven ? tr("Доказано в теста") : tr("Не е доказано")}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3 className="card-h" style={{ marginTop: 28 }}><Tip k="strength">{tr("Относителна сила")}</Tip></h3>
            <ul className="plain">
              {brain.strength.map((s) => <li key={s.cls}><b>{tr(CLASS_LABEL[s.cls])}:</b> {tr(" най-силните ")}{fmtPct(s.top)} {tr(" на месец, всички ")}{fmtPct(s.avg)}{tr(", най-слабите ")}{fmtPct(s.bottom)}{tr(". По-добре от средното в ")}{pc(s.better)} {tr(" от ")}{s.months} {tr(" месеца. ")}<span className={s.supported ? "up" : "faint"}>{s.supported ? tr("Обещаващо, но не е сигурно.") : tr("Не е доказано.")}</span></li>)}
            </ul>
            <p className="faint" style={{ fontSize: 13 }}>{tr("Числата за силата са завишени, защото списъкът е от имена, които днес са известни. Фирмите, които са се провалили, липсват. При Forex не са включени лихвите, затова резултатът не се брои.")}</p>
          </>
        )}
      </section>
      <p className="footer">{tr("Минали резултати не гарантират бъдещи. Не е финансов съвет.")}</p>
    </main>
  );
}
