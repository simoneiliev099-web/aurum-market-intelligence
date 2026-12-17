"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Tip from "@/components/Tip";
import { pc, useBrain } from "@/components/useBrain";
import type { Quality } from "@/lib/brain";
import { cls, fmtPct } from "@/lib/format";
import type { Entry, Journal, Kind } from "@/lib/journal";
import { CLASS_LABEL } from "@/lib/universe";

const KIND: Record<Kind, { t: string; s: string }> = {
  reliable: { t: "Надеждни сигнали", s: "Само с доказано предимство" },
  test: { t: "Тестови сигнали", s: "Наблюдаваме ги, не са за истински пари" },
  strength: { t: "Най-силни акции", s: "5 нови на седмица, за 20 търговски дни" },
};
const day = (d: number | null) => (d ? new Date(d * 864e5).toLocaleDateString("bg-BG", { day: "numeric", month: "short" }) : "—");
const pts = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}`;
const Edge = ({ q }: { q: Quality | null }) => (q ? <><b className={cls(q.edge)}>{pts(q.edge)}</b> <span className="faint">({pts(q.lo)} до {pts(q.hi)})</span></> : <span className="faint">малко случаи</span>);

/** Сбор на резултатите на приключилите сигнали, по дата на приключване. */
function Curve({ list }: { list: Entry[] }) {
  const c = list.filter((e) => e.closed && e.ret !== null).sort((a, b) => a.exitDay! - b.exitDay!);
  if (c.length < 5) return <p className="muted" style={{ fontSize: 14 }}>Графиката ще се появи след първите 5 приключили сигнала.</p>;
  let s = 0;
  const v = [0, ...c.map((e) => (s += e.ret!))], lo = Math.min(...v), hi = Math.max(...v), y = (x: number) => 110 - ((x - lo) / (hi - lo || 1)) * 100;
  return (
    <svg viewBox="0 0 600 120" style={{ width: "100%" }} role="img" aria-label={`Сбор от резултатите: ${pts(s)} процента`}>
      <line x1="0" x2="600" y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.15)" strokeDasharray="4 4" />
      <polyline fill="none" stroke="#d4af37" strokeWidth="2" points={v.map((x, i) => `${(i / (v.length - 1)) * 600},${y(x)}`).join(" ")} />
    </svg>
  );
}

export default function JournalPage() {
  const { brain } = useBrain();
  const [j, setJ] = useState<Journal | null>(null);
  const [kind, setKind] = useState<Kind | "all">("all");
  const at = brain?.at;
  useEffect(() => { fetch("/api/journal").then((r) => r.json()).then(setJ).catch(() => {}); }, [at]);
  const list = (j?.entries || []).filter((e) => kind === "all" || e.kind === kind);

  return (
    <main className="shell fade-in">
      <section className="today-hero" style={{ textAlign: "left", paddingBottom: 20 }}>
        <div className="eyebrow">Дневник</div>
        <h1>Колко <span className="gold-text">познава наистина?</span></h1>
        <p className="muted" style={{ maxWidth: 680 }}>Всеки ден записваме какво казва моделът, преди да знаем какво ще стане. После проверяваме. Грешките също остават тук. Записва се само когато приложението е пуснато.</p>
      </section>

      <section className="grid g-3" style={{ marginBottom: 28 }}>
        {(j?.summary || []).map((s) => (
          <div className="panel panel-pad" key={s.kind}>
            <div className="stat-label">{KIND[s.kind].t}</div>
            <div className="stat-value num">{s.closed ? `${s.right} от ${s.closed}` : "още няма"}</div>
            <div className="stat-sub">{s.closed ? `на печалба · средно ${fmtPct(s.avg)} на сигнал` : s.open ? `${s.open} чакат резултат` : KIND[s.kind].s}</div>
            {s.vsMarket !== null && <div className="stat-sub">спрямо S&P 500 (покупки на акции): {fmtPct(s.vsMarket)}</div>}
            {s.closed > 0 && s.closed < 50 && <div className="stat-sub faint">Още е рано за извод. Нужни са поне 50.</div>}
          </div>
        ))}
        {!j && [0, 1, 2].map((i) => <div key={i} className="panel skeleton" style={{ height: 130 }} />)}
      </section>

      <section className="panel panel-pad" style={{ marginBottom: 28 }}>
        <div className="panel-title" style={{ flexWrap: "wrap" }}>
          <h2>Записани сигнали</h2>
          <div className="tabs">{(["all", "reliable", "test", "strength"] as const).map((k) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "all" ? "Всички" : KIND[k].t}</button>)}</div>
        </div>
        <Curve list={list} />
        {!list.length ? <p className="muted">Тук още няма записи.</p> : (
          <div className="scroll" style={{ overflowX: "auto" }}>
            <table className="table">
              <thead><tr><th>Дата</th><th>Актив</th><th>Очакване</th><th>Вид</th><th className="r">Дни</th><th className="r"><Tip k="costs">Резултат</Tip></th><th>Състояние</th></tr></thead>
              <tbody>
                {list.slice(0, 300).map((e) => (
                  <tr key={e.id}>
                    <td className="num">{day(e.signalDay)}</td>
                    <td className="sym-cell"><Link href={`/asset/${encodeURIComponent(e.symbol)}`}><b>{e.name}</b></Link><span>{CLASS_LABEL[e.cls]}</span></td>
                    <td className={e.dir > 0 ? "up" : "down"}>{e.dir > 0 ? "▲ нагоре" : "▼ надолу"}</td>
                    <td>{KIND[e.kind].t}</td>
                    <td className="r num">{e.barsHeld} / {e.horizon}</td>
                    <td className={`r num ${cls(e.ret)}`}>{e.ret === null ? "—" : fmtPct(e.ret)}</td>
                    <td>{e.closed ? (e.ret! > 0 ? "✓ позна" : "✗ сгреши") : e.entryDay ? "тече" : "чака отваряне"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel panel-pad">
        <div className="panel-title"><h2>Честният тест</h2></div>
        <p className="muted" style={{ marginTop: 0 }}>Моделът учи само от миналото и познава месеците след това, от юни 2019 г. досега. Числата показват с колко пункта е познавал повече или по-малко от обичайното. Ако интервалът в скобите минава през 0, резултатът може да е случаен.</p>
        {!brain ? <div className="skeleton" style={{ height: 200 }} /> : (
          <>
            <div style={{ overflowX: "auto" }}>
              <table className="table num">
                <thead><tr><th>Вид</th><th>Напред</th><th>Всички дни</th><th>Силни сигнали</th><th className="expert-only">С филтър за режима</th><th className="expert-only">Брой силни</th><th className="expert-only">Най-лош месец</th><th>Извод</th></tr></thead>
                <tbody>
                  {brain.quality.map((q) => (
                    <tr key={q.cls + q.horizon}>
                      <td>{CLASS_LABEL[q.cls]}</td><td>{q.horizon} дни</td><td><Edge q={q.all} /></td><td><Edge q={q.strong} /></td>
                      <td className="expert-only"><Edge q={q.filtered} /></td><td className="expert-only">{q.strong?.n ?? "—"}</td>
                      <td className="expert-only">{q.strong?.worst ? `${q.strong.worst}: ${pts(q.strong.worstEdge)}` : "—"}</td>
                      <td><span className={`badge tone-${q.proven ? "buy" : "neutral"}`}>{q.proven ? "Доказано в теста" : "Не е доказано"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3 className="card-h" style={{ marginTop: 28 }}><Tip k="strength">Относителна сила</Tip></h3>
            <ul className="plain">
              {brain.strength.map((s) => <li key={s.cls}><b>{CLASS_LABEL[s.cls]}:</b> най-силните {fmtPct(s.top)} на месец, всички {fmtPct(s.avg)}, най-слабите {fmtPct(s.bottom)}. По-добре от средното в {pc(s.better)} от {s.months} месеца. <span className={s.supported ? "up" : "faint"}>{s.supported ? "Обещаващо, но не е сигурно." : "Не е доказано."}</span></li>)}
            </ul>
            <p className="faint" style={{ fontSize: 13 }}>Числата за силата са завишени, защото списъкът е от имена, които днес са известни. Фирмите, които са се провалили, липсват. При Forex не са включени лихвите, затова резултатът не се брои.</p>
          </>
        )}
      </section>
      <p className="footer">Минали резултати не гарантират бъдещи. Не е финансов съвет.</p>
    </main>
  );
}
