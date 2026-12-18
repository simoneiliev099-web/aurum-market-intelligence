"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useBrain } from "@/components/useBrain";
import { money2 } from "@/components/SizeCalc";
import { cls, fmtPct } from "@/lib/format";
import type { Kind } from "@/lib/journal";
import type { Paper, Trade } from "@/lib/paper";
import { CLASS_LABEL } from "@/lib/universe";
import { SAFETY, SAFETY_OF } from "@/lib/safety";
import SafetyBadge from "@/components/SafetyBadge";

const KIND: Record<Kind, string> = { reliable: "Надеждни сигнали", test: "Тестови сигнали", strength: "Най-силни акции" };
const day = (d: number | null, loc: string) => (d ? new Date(d * 864e5).toLocaleDateString(loc, { day: "numeric", month: "short" }) : "—");
const eur = (v: number) => money2(v, "EUR");
const signed = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${eur(v)}`);

/** Сметката (златна линия) и S&P 500 със същите 10 000 € (сива линия). */
function Curve({ p }: { p: Paper }) {
  const tr = useTr();
  const today = Math.floor(Date.now() / 864e5);
  const mine: [number, number][] = [...p.curve, [Math.max(today, p.curve[p.curve.length - 1][0]), p.equity]];
  const spy: [number, number][] = p.spy.length > 1 ? p.spy.map(([d, c]) => [d, (p.start * c) / p.spy[0][1]]) : [];
  const all = [...mine, ...spy], d0 = Math.min(...all.map((x) => x[0])), d1 = Math.max(...all.map((x) => x[0]));
  if (d1 - d0 < 2) return <p className="muted" style={{ fontSize: 14 }}>{tr("Графиката ще се появи след няколко дни търговия.")}</p>;
  const lo = Math.min(...all.map((x) => x[1])), hi = Math.max(...all.map((x) => x[1]));
  const X = (d: number) => ((d - d0) / (d1 - d0)) * 600, Y = (v: number) => 150 - ((v - lo) / (hi - lo || 1)) * 140;
  // сметката се мени на стъпала, когато сделка приключи
  const step = mine.flatMap(([d, v], i) => (i ? [`${X(d)},${Y(mine[i - 1][1])}`, `${X(d)},${Y(v)}`] : [`${X(d)},${Y(v)}`])).join(" ");
  return (
    <>
      <svg viewBox="0 0 600 160" style={{ width: "100%" }} role="img" aria-label={tr`Сметката: ${fmtPct(p.plPct)}, S&P 500: ${fmtPct(p.spyPct)}`}>
        <line x1="0" x2="600" y1={Y(p.start)} y2={Y(p.start)} stroke="rgba(255,255,255,.15)" strokeDasharray="4 4" />
        {spy.length > 1 && <polyline fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.5" points={spy.map(([d, v]) => `${X(d)},${Y(v)}`).join(" ")} />}
        <polyline fill="none" stroke="#d4af37" strokeWidth="2.5" points={step} />
      </svg>
      <div className="faint" style={{ fontSize: 13 }}><span style={{ color: "#d4af37" }}>━</span> {tr("Виртуалната сметка")} &nbsp; <span>━</span> {tr("S&P 500 със същите пари")}</div>
    </>
  );
}

function Rows({ list, open }: { list: Trade[]; open: boolean }) {
  const tr = useTr(), loc = tr("bg-BG");
  if (!list.length) return <p className="muted">{open ? tr("В момента няма отворени сделки.") : tr("Още няма приключени сделки.")}</p>;
  return (
    <div className="scroll" style={{ overflowX: "auto" }}>
      <table className="table num">
        <thead><tr><th>{tr("Актив")}</th><th>{tr("Посока")}</th><th>{tr("Сигурност")}</th><th className="r">{tr("Вход")}</th><th className="r">{open ? tr("Дни") : tr("Изход")}</th><th className="r">{tr("Сума")}</th><th className="r">{tr("Резултат")}</th></tr></thead>
        <tbody>{list.map((t) => (
          <tr key={t.id}>
            <td className="sym-cell"><Link href={`/asset/${encodeURIComponent(t.symbol)}`}><b>{tr(t.name)}</b></Link><span>{tr(CLASS_LABEL[t.cls])}</span></td>
            <td className={t.dir > 0 ? "up" : "down"}>{t.dir > 0 ? tr("▲ купува") : tr("▼ залог на спад")}</td>
            <td><SafetyBadge kind={t.kind} /></td>
            <td className="r">{day(t.openDay, loc)}</td>
            <td className="r">{open ? `${t.held} / ${t.horizon}` : day(t.closeDay, loc)}</td>
            <td className="r">{eur(t.size)}</td>
            <td className={`r ${cls(t.pl)}`}>{signed(t.pl)}<br /><span style={{ fontSize: 12 }}>{fmtPct(t.ret)}</span></td>
          </tr>))}</tbody>
      </table>
    </div>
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
  const beat = p && p.spyPct !== null ? p.plPct - p.spyPct : null;

  return (
    <main className="shell fade-in">
      <section className="today-hero" style={{ textAlign: "left", paddingBottom: 20 }}>
        <div className="eyebrow">{tr("Без истински пари")}</div>
        <h1>{tr("Виртуална ")}<span className="gold-text">{tr("сметка")}</span></h1>
        <p className="muted" style={{ maxWidth: 680 }}>{tr("AURUM получи 10 000 € фалшиви пари и сам купува и продава по най-сигурните и по-сигурните сигнали от дневника. Така виждаш дали би печелил, без да рискуваш нищо. Търгува само докато приложението е пуснато.")}</p>
      </section>

      {failed && <div className="warn-box" style={{ marginBottom: 20 }}>{tr("Не успях да заредя данните. Ще опитам пак след минута.")}</div>}
      {!p && !failed && <div className="panel skeleton" style={{ height: 160 }} />}

      {p && <>
        <section className="grid g-4" style={{ marginBottom: 20 }}>
          <div className="panel panel-pad"><div className="stat-label">{tr("Сметката сега")}</div><div className="stat-value num">{eur(p.equity)}</div><div className="stat-sub">{tr("започна с ")}{eur(p.start)}{tr(" на ")}{day(p.startDay, tr("bg-BG"))}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Печалба / загуба")}</div><div className={`stat-value num ${cls(p.pl)}`}>{signed(p.pl)}</div><div className="stat-sub">{fmtPct(p.plPct, 2)} {tr(" · с разходите за сделки")}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Срещу S&P 500")}</div><div className={`stat-value num ${cls(beat)}`}>{beat === null ? "—" : fmtPct(beat, 2)}</div><div className="stat-sub">{p.spyPct === null ? tr("още няма данни") : tr`S&P 500 за същото време: ${fmtPct(p.spyPct, 2)}`}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Сделки")}</div><div className="stat-value num">{p.closed.length ? tr`${p.wins} от ${p.closed.length}` : "0"}</div><div className="stat-sub">{p.closed.length ? tr("на печалба") : tr("още няма приключени")}{tr(" · ")}{tr`${p.open.length} отворени`}</div></div>
        </section>

        {p.closed.length > 0 && p.closed.length < 50 && <div className="warn-box" style={{ marginBottom: 20 }}>{tr("Още е рано за извод. Резултатът от малко сделки е най-вече късмет. Нужни са поне 50 приключени сделки.")}</div>}

        <section className="panel panel-pad" style={{ marginBottom: 28 }}>
          <div className="panel-title"><h2>{tr("Как върви")}</h2><span className="hint">{tr("Пари в сделки: ")}{eur(p.invested)}{tr(" · Свободни: ")}{eur(p.cash)}</span></div>
          <Curve p={p} />
          <div className="grid g-2" style={{ marginTop: 16 }}>
            {p.kinds.map((k) => <div key={k.kind}><div className="stat-label"><SafetyBadge kind={k.kind} /> {tr(KIND[k.kind])}</div><div className={`num ${cls(k.pl)}`}>{k.closed ? <>{signed(k.pl)} <span className="faint">{tr`(${k.wins} от ${k.closed} на печалба)`}</span></> : <span className="faint">{tr("още няма")}</span>}</div></div>)}
          </div>
          <p className="faint expert-only" style={{ fontSize: 13 }}>{tr("Най-голям спад от връх: ")}{fmtPct(p.maxDrawdown, 1)}{p.skipped ? tr`. Пропуснати сигнали (нямаше свободни пари): ${p.skipped}` : ""}</p>
        </section>

        <section className="panel panel-pad" style={{ marginBottom: 28 }}>
          <div className="panel-title"><h2>{tr("Отворени сделки")}</h2></div>
          <Rows list={p.open} open />
        </section>
        <section className="panel panel-pad" style={{ marginBottom: 28 }}>
          <div className="panel-title"><h2>{tr("Приключени сделки")}</h2></div>
          <Rows list={p.closed} open={false} />
        </section>
      </>}

      <section className="panel panel-pad">
        <div className="panel-title"><h2>{tr("Правилата")}</h2></div>
        <div className="grid g-3" style={{ marginBottom: 16 }}>
          {(["reliable", "strength", "test"] as Kind[]).map((k) => <div key={k}><SafetyBadge kind={k} /><p className="faint" style={{ fontSize: 13, margin: "8px 0 0" }}>{tr(SAFETY[SAFETY_OF[k]].why)}</p></div>)}
        </div>
        <ul className="plain">
          <li>{tr("Влиза само в сигнали с етикет „Най-сигурно“ и „По-сигурно“. Рисковите тестови сигнали само се записват в дневника.")}</li>
          <li>{tr("Всеки такъв сигнал получава 10% от сметката. Най-много 10 сделки наведнъж. Ако няма свободни пари, сигналът се пропуска.")}</li>
          <li>{tr("Купува на цената при отварянето на следващия ден и продава след 5 или 20 дни търговия, точно като в дневника. Без стоп и без цел.")}</li>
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
