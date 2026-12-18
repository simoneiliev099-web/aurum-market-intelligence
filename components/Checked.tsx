"use client";
import { useTr } from "@/components/Lang";
import { cls, fmtPct } from "@/lib/format";
import { RESEARCH } from "@/lib/research";

type S = { n: number; net: number; lo: number; hi: number } | null;
const cell = (s: S) => s ? <><span className={cls(s.net)}>{fmtPct(s.net, 2)}</span><br /><span className="faint" style={{ fontSize: 12 }}>{fmtPct(s.lo, 1)} … {fmtPct(s.hi, 1)}</span></> : "—";

/** Идеи, проверени честно, които не минаха теста. Показваме ги, за да е ясно защо не влизат в сделките. */
export default function Checked() {
  const tr = useTr(), R = RESEARCH;
  const term = (h: number) => (h === 5 ? tr("5 дни") : h === 20 ? tr("1 месец") : h === 60 ? tr("3 месеца") : tr("6 месеца"));
  const rows: [string, readonly { H: number; test: S; before: S }[]][] = [
    [tr("Акцията скача с над 5% след отчет: купи"), R.earnings.rise.filter((x) => x.H > 5)],
    [tr("Акцията пада с над 5% след отчет: продай на късо"), R.earnings.drop.filter((x) => x.H > 5)],
    [tr("Шеф или директор купува акции на фирмата"), R.insider.any.filter((x) => x.H > 20)],
    [tr("3 или повече шефове купуват за 30 дни"), R.insider.cluster.filter((x) => x.H > 20)],
  ];
  const base = R.base as Record<string, S>, d = R.day;
  return (
    <section className="panel panel-pad" style={{ marginBottom: 20 }}>
      <div className="panel-title"><h2>{tr("Други идеи, проверени честно")}</h2></div>
      <p className="muted" style={{ marginTop: 0 }}>{tr`Проверих ги на ${R.companies} американски фирми с безплатни данни от SEC: датите на отчетите и покупките на шефовете. Числото е колко средно сделката бие S&P 500 след такси, а под него е 99% интервал. Идея е доказана само ако целият интервал в теста 2019–2026 е над нула.`}</p>
      <div style={{ overflowX: "auto" }}>
        <table className="table num">
          <thead><tr><th>{tr("Идея")}</th><th>{tr("Срок")}</th><th className="r">2012–2019</th><th className="r">{tr("2019–2026, тест")}</th><th>{tr("Доказана?")}</th></tr></thead>
          <tbody>
            {rows.flatMap(([name, list]) => list.map((x, i) => <tr key={name + x.H}><td>{i === 0 ? name : ""}</td><td>{term(x.H)}</td><td className="r">{cell(x.before)}</td><td className="r">{cell(x.test)}</td><td>{x.test && x.test.lo > 0 ? tr("Да") : <span className="down">{tr("Не")}</span>}</td></tr>))}
            {[20, 60, 120].map((H, i) => <tr key={"b" + H}><td className="faint">{i === 0 ? tr("За сравнение: произволна акция от същите фирми") : ""}</td><td>{term(H)}</td><td className="r">—</td><td className="r">{cell(base[H])}</td><td /></tr>)}
          </tbody>
        </table>
      </div>
      <ul className="plain" style={{ marginTop: 12 }}>
        <li>{tr("До 2019 г. и двете идеи работеха. След това вече не: интервалът минава под нулата. Затова не влизат в сделките и не получават етикет „сигурно“.")}</li>
        <li>{tr("В списъка са само фирми, които са на борсата днес. Фалиралите липсват, затова всички числа са малко завишени. Честното сравнение е с реда „произволна акция“.")}</li>
      </ul>
      <h3 style={{ marginTop: 22 }}>{tr("Защитата при сделките за деня")}</h3>
      <p className="muted" style={{ marginTop: 0 }}>{tr("Тест на сигналите за деня от 2019 до 2026 г. с 5 000 € в началото. Сделките са едни и същи, сменя се само защитата.")}</p>
      <div style={{ overflowX: "auto" }}>
        <table className="table num">
          <thead><tr><th /><th className="r">{tr("Накрая")}</th><th className="r">{tr("Средно на сделка")}</th><th className="r">{tr("Най-голям спад")}</th><th className="r">{tr("Най-лош ден")}</th></tr></thead>
          <tbody>
            {([["before", tr("Без защита")], ["after", tr("Със стоп и по-малки суми (сега)")], ["noCrypto", tr("Същото, но без криптовалути")]] as const).map(([k, name]) => <tr key={k}><td>{name}</td><td className="r">{d[k].end.toLocaleString(tr("bg-BG"))} €</td><td className={`r ${cls(d[k].net)}`}>{fmtPct(d[k].net, 2)}</td><td className="r down">{fmtPct(d[k].maxDrop, 0)}</td><td className="r down">{fmtPct(d[k].worstDay, 1)}</td></tr>)}
          </tbody>
        </table>
      </div>
      <p style={{ marginBottom: 0 }}>{tr("Защитата не прави сделките за деня печеливши. Тя само намалява загубите. Без предимство таксите изяждат сметката, особено при криптовалутите.")}</p>
    </section>
  );
}
