"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useBrain } from "@/components/useBrain";
import { money2 } from "@/components/SizeCalc";
import { cls, fmtPct } from "@/lib/format";
import type { Kind } from "@/lib/journal";
import type { Account, Paper, Trade } from "@/lib/paper";
import { CLASS_LABEL } from "@/lib/universe";
import { holdName, SAFETY, SAFETY_OF } from "@/lib/safety";
import SafetyBadge from "@/components/SafetyBadge";

const day = (d: number | null, loc: string) => (d ? new Date(d * 864e5).toLocaleDateString(loc, { day: "numeric", month: "short" }) : "—");
const eur = (v: number) => money2(v, "EUR");
const signed = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${eur(v)}`);

/** Сметката (златна линия) и S&P 500 със същите пари (сива линия). */
function Curve({ a, spy }: { a: Account; spy: [number, number][] }) {
  const tr = useTr();
  const today = Math.floor(Date.now() / 864e5);
  const mine: [number, number][] = [...a.curve, [Math.max(today, a.curve[a.curve.length - 1][0]), a.equity]];
  const ref: [number, number][] = spy.length > 1 ? spy.map(([d, c]) => [d, (a.start * c) / spy[0][1]]) : [];
  const all = [...mine, ...ref], d0 = Math.min(...all.map((x) => x[0])), d1 = Math.max(...all.map((x) => x[0]));
  if (d1 - d0 < 2) return <p className="muted" style={{ fontSize: 14 }}>{tr("Графиката ще се появи след няколко дни търговия.")}</p>;
  const lo = Math.min(...all.map((x) => x[1])), hi = Math.max(...all.map((x) => x[1]));
  const X = (d: number) => ((d - d0) / (d1 - d0)) * 600, Y = (v: number) => 150 - ((v - lo) / (hi - lo || 1)) * 140;
  // сметката се мени на стъпала, когато сделка приключи
  const step = mine.flatMap(([d, v], i) => (i ? [`${X(d)},${Y(mine[i - 1][1])}`, `${X(d)},${Y(v)}`] : [`${X(d)},${Y(v)}`])).join(" ");
  return (
    <>
      <svg viewBox="0 0 600 160" style={{ width: "100%" }} role="img" aria-label={tr`Сметката: ${fmtPct(a.plPct)}`}>
        <line x1="0" x2="600" y1={Y(a.start)} y2={Y(a.start)} stroke="rgba(255,255,255,.15)" strokeDasharray="4 4" />
        {ref.length > 1 && <polyline fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.5" points={ref.map(([d, v]) => `${X(d)},${Y(v)}`).join(" ")} />}
        <polyline fill="none" stroke="#d4af37" strokeWidth="2.5" points={step} />
      </svg>
      <div className="faint" style={{ fontSize: 13 }}><span style={{ color: "#d4af37" }}>━</span> {tr("Тази сметка")} &nbsp; <span>━</span> {tr("S&P 500 със същите пари")}</div>
    </>
  );
}

function Rows({ list, open }: { list: Trade[]; open: boolean }) {
  const tr = useTr(), loc = tr("bg-BG");
  if (!list.length) return <p className="muted">{open ? tr("В момента няма отворени сделки.") : tr("Още няма приключени сделки.")}</p>;
  return (
    <div className="scroll" style={{ overflowX: "auto" }}>
      <table className="table num">
        <thead><tr><th>{tr("Актив")}</th><th>{tr("Посока")}</th><th>{tr("Срок")}</th><th>{tr("Сигурност")}</th><th className="r">{tr("Вход")}</th><th className="r">{open ? tr("Дни") : tr("Изход")}</th><th className="r">{tr("Сума")}</th><th className="r">{tr("Резултат")}</th></tr></thead>
        <tbody>{list.map((t) => (
          <tr key={t.id}>
            <td className="sym-cell"><Link href={`/asset/${encodeURIComponent(t.symbol)}`}><b>{tr(t.name)}</b></Link><span>{tr(CLASS_LABEL[t.cls])}</span></td>
            <td className={t.dir > 0 ? "up" : "down"}>{t.dir > 0 ? tr("▲ купува") : tr("▼ залог на спад")}</td>
            <td>{tr(holdName(t.horizon))}</td>
            <td><SafetyBadge kind={t.kind} /></td>
            <td className="r">{day(t.openDay, loc)}</td>
            <td className="r">{open ? `${t.held} / ${t.horizon}` : day(t.closeDay, loc)}</td>
            <td className="r">{eur(t.size)}</td>
            <td className={`r ${cls(t.pl)}`}>{signed(t.pl)}<br /><span style={{ fontSize: 12 }}>{fmtPct(t.ret)}{t.stopped ? tr(" · стоп") : ""}</span></td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}

/** Една от двете части на сметката. */
function Part({ a, title, sub, spy, terms }: { a: Account; title: string; sub: string; spy: [number, number][]; terms: boolean }) {
  const tr = useTr();
  return (
    <section className="panel panel-pad" style={{ marginBottom: 28 }}>
      <div className="panel-title"><h2>{tr(title)}</h2><span className="hint">{tr(sub)}</span></div>
      <div className="grid g-3" style={{ marginBottom: 16 }}>
        <div><div className="stat-label">{tr("Сега")}</div><div className="stat-value num">{eur(a.equity)}</div><div className="stat-sub">{tr("започна с ")}{eur(a.start)}</div></div>
        <div><div className="stat-label">{tr("Печалба / загуба")}</div><div className={`stat-value num ${cls(a.pl)}`}>{signed(a.pl)}</div><div className="stat-sub">{fmtPct(a.plPct, 2)}</div></div>
        <div><div className="stat-label">{tr("Сделки")}</div><div className="stat-value num">{a.count ? tr`${a.wins} от ${a.count}` : "0"}</div><div className="stat-sub">{a.count ? tr("на печалба") : tr("още няма приключени")}{tr(" · ")}{tr`${a.open.length} отворени`}</div></div>
      </div>
      <Curve a={a} spy={spy} />
      {terms && (
        <div style={{ overflowX: "auto", marginTop: 16 }}>
          <table className="table num">
            <thead><tr><th>{tr("Срок")}</th><th className="r">{tr("Отворени")}</th><th className="r">{tr("Приключени")}</th><th className="r">{tr("На печалба")}</th><th className="r">{tr("Резултат")}</th></tr></thead>
            <tbody>{a.terms.map((t) => <tr key={t.hold}><td>{tr(holdName(t.hold))}</td><td className="r">{t.open}</td><td className="r">{t.closed}</td><td className="r">{t.closed ? t.wins : "—"}</td><td className={`r ${cls(t.pl)}`}>{t.closed ? signed(t.pl) : "—"}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <p className="faint" style={{ fontSize: 13 }}>{tr("Пари в сделки: ")}{eur(a.invested)}{tr(" · Свободни: ")}{eur(a.cash)}<span className="expert-only">{tr(" · Най-голям спад от връх: ")}{fmtPct(a.maxDrawdown, 1)}{a.skipped ? tr`. Пропуснати сигнали (нямаше свободни пари): ${a.skipped}` : ""}</span></p>
      <h3 className="card-h" style={{ marginTop: 20 }}>{tr("Отворени сделки")}</h3>
      <Rows list={a.open} open />
      <h3 className="card-h" style={{ marginTop: 20 }}>{tr("Приключени сделки")}</h3>
      <Rows list={a.closed} open={false} />
    </section>
  );
}

export default function PaperPage() {
  const tr = useTr();
  const { brain } = useBrain();
  const [p, setP] = useState<Paper | null>(null), [failed, setFailed] = useState(false), [ask, setAsk] = useState(false), [msg, setMsg] = useState("");
  const load = () => fetch("/api/paper").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { setP(d); setFailed(false); }).catch(() => setFailed(true));
  const at = brain?.at;
  useEffect(() => { load(); }, [at]);
  const reset = async () => {
    const r = await fetch("/api/paper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reset: true }) }).then((x) => x.json()).catch(() => ({ error: "Няма връзка с приложението." }));
    setAsk(false); setMsg(r.error ? tr(r.error) : tr("Готово. Сметката започва отначало с утрешните сигнали."));
    load();
  };
  const beat = p && p.spyPct !== null ? p.plPct - p.spyPct : null, count = p ? p.short.count + p.long.count : 0;

  return (
    <main className="shell fade-in">
      <section className="today-hero" style={{ textAlign: "left", paddingBottom: 20 }}>
        <div className="eyebrow">{tr("Без истински пари")}</div>
        <h1>{tr("Виртуална ")}<span className="gold-text">{tr("сметка")}</span></h1>
        <p className="muted" style={{ maxWidth: 680 }}>{tr("AURUM получи 10 000 € фалшиви пари, разделени на две: краткосрочна част за сделки в рамките на деня и дългосрочна за срокове от 1 месец до 2 години. Сам купува и продава по сигналите от дневника. Търгува само докато приложението е пуснато.")}</p>
      </section>

      {failed && <div className="warn-box" style={{ marginBottom: 20 }}>{tr("Не успях да заредя данните. Ще опитам пак след минута.")}</div>}
      {!p && !failed && <div className="panel skeleton" style={{ height: 160 }} />}

      {p && <>
        <section className="grid g-3" style={{ marginBottom: 20 }}>
          <div className="panel panel-pad"><div className="stat-label">{tr("Цялата сметка")}</div><div className="stat-value num">{eur(p.equity)}</div><div className="stat-sub">{tr("започна с ")}{eur(p.start)}{tr(" на ")}{day(p.startDay, tr("bg-BG"))}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Печалба / загуба")}</div><div className={`stat-value num ${cls(p.pl)}`}>{signed(p.pl)}</div><div className="stat-sub">{fmtPct(p.plPct, 2)} {tr(" · с разходите за сделки")}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Срещу S&P 500")}</div><div className={`stat-value num ${cls(beat)}`}>{beat === null ? "—" : fmtPct(beat, 2)}</div><div className="stat-sub">{p.spyPct === null ? tr("още няма данни") : tr`S&P 500 за същото време: ${fmtPct(p.spyPct, 2)}`}</div></div>
        </section>

        {count > 0 && count < 50 && <div className="warn-box" style={{ marginBottom: 20 }}>{tr("Още е рано за извод. Резултатът от малко сделки е най-вече късмет. Нужни са поне 50 приключени сделки.")}</div>}

        <div className="grid g-2" style={{ alignItems: "start" }}>
          <Part a={p.short} spy={p.spy} terms={false} title="Краткосрочна · за деня" sub="5 000 € · и рискови сигнали" />
          <Part a={p.long} spy={p.spy} terms title="Дългосрочна · 1 месец до 2 години" sub="5 000 € · само по-сигурните" />
        </div>
      </>}

      {brain?.long?.length ? (
        <section className="panel panel-pad" style={{ marginBottom: 28 }}>
          <div className="panel-title"><h2>{tr("Как биха се справили дългосрочните в миналото")}</h2></div>
          <p className="muted" style={{ marginTop: 0 }}>{tr("Всеки месец от последните 10 години: петте най-силни акции над 200-дневната средна, задържани за срока, срещу всички акции в списъка.")}</p>
          <div style={{ overflowX: "auto" }}>
            <table className="table num">
              <thead><tr><th>{tr("Срок")}</th><th className="r">{tr("Най-силните")}</th><th className="r">{tr("Всички акции")}</th><th className="r">{tr("По-добре в")}</th><th className="r">{tr("Проверки")}</th></tr></thead>
              <tbody>{brain.long.map((q) => <tr key={q.hold}><td>{tr(holdName(q.hold))}</td><td className={`r ${cls(q.top)}`}>{fmtPct(q.top, 1)}</td><td className={`r ${cls(q.avg)}`}>{fmtPct(q.avg, 1)}</td><td className="r">{Math.round(q.better * 100)}%</td><td className="r">{q.starts}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="faint" style={{ fontSize: 13 }}>{tr("Внимание: това е завишено. Списъкът е от фирми, които днес са известни, а провалилите се липсват. Честният тест на страница „Стратегия“ показва, че при 1 месец най-силните не бият S&P 500.")}</p>
        </section>
      ) : null}

      <section className="panel panel-pad">
        <div className="panel-title"><h2>{tr("Правилата")}</h2></div>
        <div className="grid g-3" style={{ marginBottom: 16 }}>
          {(["reliable", "strength", "test"] as Kind[]).map((k) => <div key={k}><SafetyBadge kind={k} /><p className="faint" style={{ fontSize: 13, margin: "8px 0 0" }}>{tr(SAFETY[SAFETY_OF[k]].why)}</p></div>)}
        </div>
        <ul className="plain">
          <li>{tr("Краткосрочна част: купува при отварянето на борсата и продава при затварянето ѝ същия ден. Не държи нищо през нощта. Всяка сделка е до 20% от частта, най-много 5 наведнъж.")}</li>
          <li>{tr("Защита при сделките за деня: стоп на 1,5 пъти обичайния размах на актива за деня. Когато активът или целият пазар са нервни, сумата е по-малка, до 4 пъти. Суровините не се търгуват за деня, защото цената им при отварянето не е надеждна. Криптовалутите също, защото в теста там се губеше най-много.")}</li>
          <li>{tr("Краткосрочната част влиза и в рискови сигнали (червен етикет). Те не са доказани, а таксите при всекидневна търговия тежат много.")}</li>
          <li>{tr("Дългосрочна част: всеки срок (1, 2, 3, 5 месеца, 1 и 2 години) има свой равен дял и най-много 3 сделки. Влиза само в „Най-сигурно“ и „По-сигурно“. Продава, когато срокът изтече.")}</li>
          <li>{tr("Ако няма свободни пари, сигналът се пропуска. Без стоп и без цел.")}</li>
          <li>{tr("Таксите и спредът са извадени. Валутните курсове не са: всяка сделка се брои в процент, все едно е в евро.")}</li>
          <li>{tr("Нищо на пазара не е напълно сигурно. „Най-сигурно“ значи само „най-добре проверено досега“.")}</li>
          <li>{tr("Резултатът се смята от дневника, затова не може да се промени след това. Мисли за това като за тест, а не като за обещание.")}</li>
        </ul>
        {msg && <p className="muted" role="status">{msg}</p>}
        {ask
          ? <p>{tr("Сигурен ли си? Сделките досега няма да се броят. ")}<button className="btn-link down" onClick={reset}>{tr("Да, започни отначало")}</button> <button className="btn-link" onClick={() => setAsk(false)}>{tr("Не")}</button></p>
          : <button className="btn btn-ghost" onClick={() => { setMsg(""); setAsk(true); }}>{tr("Започни отначало")}</button>}
      </section>
      <p className="footer">{tr("Това са фалшиви пари. AURUM не купува и не продава нищо истинско. Не е финансов съвет.")}</p>
    </main>
  );
}
