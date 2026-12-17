"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { fmtPrice } from "@/lib/format";
import type { PublicSettings } from "@/lib/settings";
import { positionSize, quoteCurrency } from "@/lib/sizing";
import type { AssetClass } from "@/lib/universe";
import Tip from "./Tip";

const trim = (v: number) => String(Number(v.toPrecision(7)));
export const num = (s: string) => { const v = Number(s.replace(/\s/g, "").replace(",", ".")); return s.trim() && Number.isFinite(v) ? v : NaN; };
export const money2 = (v: number, c: string) => `${v < 0 ? "-" : ""}${c === "EUR" ? "€" : "$"}${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const COST: Record<AssetClass, number> = { stock: 0.001, crypto: 0.003, forex: 0.0003, commodity: 0.0008, index: 0.0005 };

export default function SizeCalc({ symbol, name, cls, currency, price, riskPct }: { symbol: string; name: string; cls: AssetClass; currency: string; price: number; riskPct: number }) {
  const tr = useTr();
  const ccy = quoteCurrency(symbol, cls, currency), pence = currency === "GBp" && cls !== "forex";
  const [set, setSet] = useState<PublicSettings | null>(null);
  const [account, setAccount] = useState(""), [risk, setRisk] = useState("1"), [dir, setDir] = useState<1 | -1>(1);
  const [entry, setEntry] = useState(trim(price)), [stop, setStop] = useState(trim(price * (1 - riskPct)));
  const [rate, setRate] = useState<number | null>(null), [bad, setBad] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then((s: PublicSettings) => { setSet(s); setAccount(String(s.account)); setRisk(String(s.risk)); }).catch(() => setBad(true));
  }, []);
  const cur = set?.currency;
  useEffect(() => {
    if (!cur) return;
    let on = true;
    setRate(null); setBad(false);
    fetch(`/api/fx?from=${ccy}&to=${cur}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => on && setRate(d.rate)).catch(() => on && setBad(true));
    return () => { on = false; };
  }, [ccy, cur]);

  const e = num(entry), s = num(stop), wrong = e > 0 && s > 0 && (e - s) * dir <= 0;
  const r = useMemo(() => (rate && !wrong ? positionSize({ cls, account: num(account), riskPct: num(risk), entry: e, stop: s, rate, cost: COST[cls] }) : null), [account, risk, e, s, rate, cls, wrong]);
  const flip = (d: 1 | -1) => { setDir(d); if (e > 0) setStop(trim(e * (1 - d * riskPct))); };
  const unit = cls === "stock" ? (r?.qty === 1 ? tr("акция") : r?.fractional ? tr("от 1 акция") : tr("акции")) : cls === "crypto" ? symbol.split("-")[0] : cls === "forex" ? symbol.slice(0, 3) : tr("бр.");
  const c = cur || "EUR";

  return (
    <div className="panel panel-pad">
      <div className="panel-title" style={{ flexWrap: "wrap" }}>
        <h3>{tr("Колко да купя?")}</h3>
        <div className="tabs"><button className={dir > 0 ? "on" : ""} onClick={() => flip(1)}>{tr("Купувам")}</button><button className={dir < 0 ? "on" : ""} onClick={() => flip(-1)}>{tr("Залагам на спад")}</button></div>
      </div>
      <div className="grid g-4">
        <div className="field"><label htmlFor="sc-a">{tr("Всичките ми пари (")}{c})</label><input id="sc-a" inputMode="decimal" value={account} onChange={(x) => setAccount(x.target.value)} /></div>
        <div className="field"><label htmlFor="sc-r">{tr("Риск, % ")}<Tip k="risk" /></label><input id="sc-r" inputMode="decimal" value={risk} onChange={(x) => setRisk(x.target.value)} /></div>
        <div className="field"><label htmlFor="sc-e">{tr("Цена на вход")}{pence ? tr(" (пенсове)") : ""}</label><input id="sc-e" inputMode="decimal" value={entry} onChange={(x) => setEntry(x.target.value)} /></div>
        <div className="field"><label htmlFor="sc-s">{tr("Стоп ")}<Tip k="stop" /></label><input id="sc-s" inputMode="decimal" value={stop} onChange={(x) => setStop(x.target.value)} /></div>
      </div>
      <div className="verdict num" style={{ marginTop: 18 }} aria-live="polite">
        {bad ? <span className="muted">{tr("Валутният курс не се зареди. Опитай пак след малко.")}</span>
          : wrong ? <span className="down">{dir > 0 ? tr("При покупка стопът трябва да е под цената на вход.") : tr("При залог на спад стопът трябва да е над цената на вход.")}</span>
          : !r ? <span className="muted">{tr("Попълни и четирите полета.")}</span>
          : r.tooSmall ? <span>{tr("С този риск не стига дори за ")}{cls === "forex" ? tr("0.01 лот") : cls === "crypto" ? tr("най-малкото количество") : tr("0.01 брой")}{tr(". По-добре пропусни сделката.")}</span>
          : <>
            <h4>{cls === "forex" ? <>{r.lots!.toFixed(2)} {tr(" лота ")}<Tip k="lot" /> <span className="muted" style={{ fontSize: 16 }}>({r.qty.toLocaleString("en-US")} {unit})</span></> : <>{r.qty.toLocaleString("en-US", { maximumFractionDigits: 8 })} {unit}</>}</h4>
            <p style={{ margin: 0 }}>{tr("Струва ")}<b>{money2(r.value, c)}</b>{cls !== "forex" && <> ({(r.share * 100).toFixed(0)}{tr("% от парите ти)")}</>}{tr(". Ако стигне стопа, губиш около ")}<b className="down">{money2(r.risk, c)}</b> ({r.riskPct.toFixed(1)}%).</p>
          </>}
      </div>
      {r && !r.tooSmall && <>
        {r.fractional && <p className="muted" style={{ fontSize: 13.5, margin: "12px 0 0" }}>{tr("Това е по-малко от 1 цяла. Провери дали брокерът ти продава части. Ако не, пропусни сделката: 1 цяла е по-голям риск от избрания.")}</p>}
        {r.capped && <div className="warn-box" style={{ marginTop: 12 }}>{tr("⚠ Парите ти стигат само за толкова. Не взимай заем, за да купиш повече.")}</div>}
        {r.big && <div className="warn-box" style={{ marginTop: 12 }}>{tr("⚠ Това е ")}{(r.share * 100).toFixed(0)}{tr("% от парите ти в един актив. Над 20% е много. Помисли за по-малко.")}</div>}
        {r.leverage && <div className="warn-box" style={{ marginTop: 12 }}>{tr("⚠ Позицията е ")}{r.share.toFixed(1)} {tr(" пъти по-голяма от сметката ти. Това става само с ливъридж (пари назаем от брокера).")}</div>}
        {dir > 0 && <Link className="btn btn-ghost" style={{ display: "inline-block", marginTop: 14 }} href={`/portfolio?${new URLSearchParams({ symbol, name, price: String(pence ? e / 100 : e), qty: String(r.qty), stop: String(pence ? s / 100 : s) })}`}>{tr("Купих го, запиши")}</Link>}
      </>}
      <p className="faint" style={{ fontSize: 12.5, marginBottom: 0 }}>{tr("Стопът е само предложение според обичайното дневно движение. Цената може да го прескочи, например след лоша новина през нощта. Последна цена: ")}{fmtPrice(price, cls === "forex" ? "" : currency)}.</p>
    </div>
  );
}
