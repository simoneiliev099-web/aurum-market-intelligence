"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useState } from "react";
import Link from "next/link";
import EquityChart from "@/components/EquityChart";
import Tip from "@/components/Tip";
import Checked from "@/components/Checked";
import { cls, fmtPct } from "@/lib/format";
import type { Line, Strategy } from "@/lib/strategy";

const COLOR: Record<string, string> = { fair: "#b8901f", spy: "#4a8fe0", equal: "#c2618f" };
const grown = (l: Line) => `$${Math.round(l.points.at(-1)! * 10000).toLocaleString("en-US")}`;

export default function StrategyPage() {
  const tr = useTr();
  const [d, setD] = useState<{ strategy: Strategy | null; building: boolean; error: string | null } | null>(null);
  useEffect(() => {
    let on = true, id: ReturnType<typeof setTimeout>;
    const load = async () => {
      const r = await fetch("/api/strategy").then((x) => x.json()).catch(() => null);
      if (!on) return;
      if (r) setD(r);
      if (!r?.strategy) id = setTimeout(load, 5000);
    };
    load();
    return () => { on = false; clearTimeout(id); };
  }, []);
  const s = d?.strategy, get = (k: string) => s!.lines.find((l) => l.key === k)!;
  const fair = s && get("fair"), spy = s && get("spy"), biased = s && get("biased"), equal = s && get("equal");
  const wins = !!s && !!fair && !!spy && fair.stats.cagr > spy.stats.cagr && fair.stats.sharpe > spy.stats.sharpe && s.tEqual > 2;

  return (
    <main className="shell fade-in">
      <section className="today-hero" style={{ textAlign: "left", paddingBottom: 20 }}>
        <div className="eyebrow">{tr("Тест с минали данни")}</div>
        <h1>{tr("Да купуваш ")}<span className="gold-text">{tr("10-те най-силни")}</span>?</h1>
        <p className="muted" style={{ maxWidth: 720 }}>{tr("Всеки месец купуваме 10-те акции от S&P 500, които са поскъпнали най-много за 12 месеца (без последния). Равни части, 0.1% разход на всяка покупка и продажба. Правилото е избрано предварително и не е нагласяно по резултата.")}</p>
      </section>
      {!s && <div className="none"><div className="none-h">{d?.error && !d.building ? tr("Не се получи") : tr("Смятам…")}</div><p>{d?.error && !d.building ? tr(d.error) : tr("Зареждам цените на около 1000 фирми от 2005 г. Първия път отнема до няколко минути.")}</p></div>}
      {s && fair && spy && biased && equal && <>
        <section className="verdict" style={{ marginBottom: 20 }}>
          <h4>{wins ? tr("В теста бие индекса") : tr("Не бие индекса")}</h4>
          <p style={{ margin: 0 }}>{tr("$10,000 от ")}{s.from.slice(0, 4)} {tr(" г. щяха да станат ")}<b>{grown(fair)}</b>{tr(". Ако просто беше купил S&P 500: ")}<b>{grown(spy)}</b>{tr(". Най-големият спад щеше да е ")}<b className="down">{fmtPct(fair.stats.maxDD, 0)}</b> {tr(" срещу ")}<b className="down">{fmtPct(spy.stats.maxDD, 0)}</b>.</p>
        </section>
        <section className="panel panel-pad" style={{ marginBottom: 20 }}>
          <div className="panel-title"><h2>{tr("Колко щяха да станат $10,000")}</h2></div>
          <EquityChart days={s.days} lines={["fair", "spy", "equal"].map((k) => ({ key: k, name: tr(get(k).name), color: COLOR[k], points: get(k).points }))} />
        </section>
        <section className="panel panel-pad" style={{ marginBottom: 20 }}>
          <div className="panel-title"><h2>{tr("Защо списъкът е толкова важен")}</h2></div>
          <p style={{ marginTop: 0 }}>{tr("Ако избираме само от фирмите, които са в индекса ")}<b>{tr("днес")}</b>{tr(", тестът показва ")}<b>{fmtPct(biased.stats.cagr)}</b> {tr(" на година. С фирмите, които са били там ")}<b>{tr("тогава")}</b>{tr(", остават ")}<b>{fmtPct(fair.stats.cagr)}</b>{tr(". Разликата не е умение. Днешният списък вече „знае“ кои са успели.")}</p>
          <div className="scroll" style={{ overflowX: "auto", maxHeight: "none" }}>
            <table className="table num">
              <thead><tr><th>{tr("Вариант")}</th><th className="r"><Tip k="cagr">{tr("На година")}</Tip></th><th className="r"><Tip k="dd">{tr("Най-голям спад")}</Tip></th><th className="r"><Tip k="sharpe">Sharpe</Tip></th><th className="r">{tr("Най-лоша година")}</th><th className="r">{s.from.slice(0, 4)}–2015</th><th className="r">2016–{s.to.slice(0, 4)}</th></tr></thead>
              <tbody>{s.lines.map((l) => (
                <tr key={l.key}><td className="sym-cell" style={{ minWidth: 240 }}><b>{tr(l.name)}</b><span style={{ whiteSpace: "normal" }}>{tr(l.note)}</span></td>
                  <td className="r"><b>{fmtPct(l.stats.cagr)}</b></td><td className="r down">{fmtPct(l.stats.maxDD, 0)}</td><td className="r">{l.stats.sharpe.toFixed(2)}</td><td className="r">{l.stats.worstYearName}: {fmtPct(l.stats.worstYear, 0)}</td><td className="r">{fmtPct(l.first.cagr)}</td><td className="r">{fmtPct(l.second.cagr)}</td></tr>))}</tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: 14 }}>{tr("10-те най-силни са били по-добре от S&P 500 в ")}{Math.round(s.beatMonths.spy * 100)}{tr("% от ")}{s.beatMonths.n} {tr(" месеца.")}</p>
        </section>
        <section className="grid g-2 cards" style={{ marginBottom: 20 }}>
          <div className="panel panel-pad">
            <div className="panel-title"><h2>{tr("Година по година")}</h2></div>
            <div className="scroll" style={{ maxHeight: 460 }}><table className="table num">
              <thead><tr><th>{tr("Година")}</th><th className="r">{tr("10-те най-силни")}</th><th className="r">S&P 500</th><th className="r">{tr("Разлика")}</th></tr></thead>
              <tbody>{Object.keys(fair.years).sort().reverse().map((y) => { const a = fair.years[+y], b = spy.years[+y]; return <tr key={y}><td>{y}</td><td className={`r ${cls(a)}`}>{fmtPct(a)}</td><td className={`r ${cls(b)}`}>{fmtPct(b)}</td><td className={`r ${cls(a - b)}`}>{fmtPct(a - b)}</td></tr>; })}</tbody>
            </table></div>
          </div>
          <div className="panel panel-pad">
            <div className="panel-title"><h2>{tr("Най-силните сега")}</h2></div>
            <p className="muted" style={{ margin: "0 0 10px", fontSize: 14 }}>{tr("За любопитство, не съвет за покупка. Членовете на индекса са към ")}{new Date(s.membersTo).toLocaleDateString(tr("bg-BG"))}.</p>
            {s.now.list.map((a, i) => <div className="idea idea-top" key={a.symbol}><Link href={`/asset/${a.symbol}`}><span className="faint">{i + 1}.</span> <b>{tr(a.name)}</b></Link><span className="num up">{fmtPct(a.momentum, 0)}</span></div>)}
          </div>
        </section>
        <Checked />
        <section className="panel panel-pad">
          <div className="panel-title"><h2>{tr("Какво още липсва")}</h2></div>
          <ul className="plain">
            <li>{tr("В индекса са минали ")}{s.members} {tr(" символа. Безплатни цени намерих за ")}{s.found}{tr(". За останалите ")}{s.missing.length} {tr(" (купени или фалирали фирми, например Lehman Brothers) Yahoo няма данни.")}</li>
            <li>{tr("За ")}{s.coverage[0].year} {tr(" г. имаме ")}{Math.round(s.coverage[0].share * 100)}{tr("% от фирмите, за 2015 г. ")}{Math.round((s.coverage.find((c) => c.year === 2015)?.share || 0) * 100)}{tr("%, днес ")}{Math.round(s.coverage.at(-1)!.share * 100)}{tr("%. Затова старите години са по-малко сигурни. Истинският резултат може да е и по-лош, и по-добър.")}</li>
            <li>{tr("„Всички с равни части“ има същата липса, затова е най-честното сравнение: ")}{fmtPct(equal.stats.cagr)} {tr(" на година.")}</li>
            <li>{tr("Данъците не са сметнати. Стратегията сменя акциите често, а това обикновено значи повече данъци.")}</li>
          </ul>
          <details style={{ marginTop: 12 }}><summary>{tr("Символи без данни (")}{s.missing.length})</summary><p className="faint num" style={{ fontSize: 12 }}>{s.missing.join(", ")}</p></details>
        </section>
      </>}
      <p className="footer">{tr("Състав на S&P 500 по дати: fja05680/sp500 (MIT). Цени: Yahoo Finance, с дивидентите. Минали резултати не гарантират бъдещи.")}</p>
    </main>
  );
}
