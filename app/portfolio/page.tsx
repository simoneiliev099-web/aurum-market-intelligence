"use client";
import { useTr } from "@/components/Lang";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import SearchBar from "@/components/SearchBar";
import Tip from "@/components/Tip";
import { money2, num } from "@/components/SizeCalc";
import { cls, fmtPct, fmtPrice, timeAgo } from "@/lib/format";
import { useLang } from "@/components/Lang";
import type { Alert } from "@/lib/alerts";
import type { LivePortfolio, LivePosition } from "@/lib/portfolio";
import { CLASS_LABEL } from "@/lib/universe";

interface Form { id?: string; symbol: string; name: string; dir: 1 | -1; date: string; price: string; qty: string; stop: string; target: string }
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const empty = (): Form => ({ symbol: "", name: "", dir: 1, date: today(), price: "", qty: "", stop: "", target: "" });

export default function PortfolioPage() {
  const tr = useTr();
  const lang = useLang();
  const [p, setP] = useState<LivePortfolio | null>(null), [alerts, setAlerts] = useState<Alert[]>([]);
  const [form, setForm] = useState<Form | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);

  const load = useCallback(async () => {
    await Promise.all([
      fetch("/api/portfolio").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { setP(d); setFailed(false); }).catch(() => setFailed(true)),
      fetch("/api/alerts").then((r) => r.json()).then((d) => setAlerts(d.alerts)).catch(() => {}),
    ]);
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(load, 60_000), u = new URLSearchParams(window.location.search);
    if (u.get("symbol")) {
      setForm({ ...empty(), symbol: u.get("symbol")!, name: u.get("name") || u.get("symbol")!, price: u.get("price") || "", qty: u.get("qty") || "", stop: u.get("stop") || "" });
      window.history.replaceState(null, "", "/portfolio");
    }
    return () => clearInterval(id);
  }, [load]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => f && { ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const stop = form.stop.trim() ? num(form.stop) : null, target = form.target.trim() ? num(form.target) : null;
    if (Number.isNaN(stop) || Number.isNaN(target)) return setError(tr("Стопът и целта трябва да са числа."));
    setBusy(true); setError("");
    const r = await fetch("/api/portfolio", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, price: num(form.price), qty: num(form.qty), stop, target }),
    }).then((x) => x.json()).catch(() => ({ error: tr("Няма връзка с приложението.") }));
    setBusy(false);
    if (r.error) return setError(r.error);
    setForm(null); load();
  };
  const remove = async (id: string) => { await fetch(`/api/portfolio?id=${id}`, { method: "DELETE" }).catch(() => {}); setAsk(null); load(); };
  const edit = (r: LivePosition) => { setError(""); setForm({ id: r.id, symbol: r.symbol, name: r.name, dir: r.dir, date: r.date, price: String(r.price), qty: String(r.qty), stop: r.stop === null ? "" : String(r.stop), target: r.target === null ? "" : String(r.target) }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const c = p?.currency || "EUR", pr = (r: LivePosition, v: number | null) => fmtPrice(v, r.cls === "forex" ? "" : r.currency);

  return (
    <main className="shell fade-in">
      <section className="today-hero" style={{ textAlign: "left", paddingBottom: 20 }}>
        <div className="eyebrow">{tr("Само на твоя компютър")}</div>
        <h1>{tr("Моите ")}<span className="gold-text">{tr("инвестиции")}</span></h1>
        {!form && <button className="btn" onClick={() => { setError(""); setForm(empty()); }}>{tr("+ Добави покупка")}</button>}
      </section>

      {form && (
        <form className="panel panel-pad" style={{ marginBottom: 28, zIndex: 6, overflow: "visible" }} onSubmit={save}>
          <div className="panel-title"><h2>{form.id ? tr("Промени") : tr("Какво купи?")}</h2></div>
          {form.symbol ? (
            <p style={{ marginTop: 0 }}><b>{tr(form.name)}</b> <span className="faint">{form.symbol}</span> {!form.id && <button type="button" className="btn-link" onClick={() => setForm({ ...form, symbol: "", name: "" })}>{tr("смени")}</button>}</p>
          ) : <div style={{ marginBottom: 18 }}><SearchBar onPick={(h) => setForm((f) => f && { ...f, symbol: h.symbol, name: h.name })} placeholder={tr("Търси какво купи: Tesla, BTC…")} /></div>}
          <div className="grid g-3">
            <div className="field"><label htmlFor="pf-d">{tr("Дата")}</label><input id="pf-d" type="date" value={form.date} max={today()} onChange={set("date")} required /></div>
            <div className="field"><label htmlFor="pf-p">{tr("Цена за 1 брой")}</label><input id="pf-p" inputMode="decimal" value={form.price} onChange={set("price")} required /></div>
            <div className="field"><label htmlFor="pf-q">{tr("Колко броя")}</label><input id="pf-q" inputMode="decimal" value={form.qty} onChange={set("qty")} required /></div>
            <div className="field"><label htmlFor="pf-s">{tr("Стоп (ако имаш) ")}<Tip k="stop" /></label><input id="pf-s" inputMode="decimal" value={form.stop} onChange={set("stop")} /></div>
            <div className="field"><label htmlFor="pf-t">{tr("Цел (ако имаш)")}</label><input id="pf-t" inputMode="decimal" value={form.target} onChange={set("target")} /></div>
            <div className="field"><label>{tr("Посока")}</label><div className="tabs"><button type="button" className={form.dir > 0 ? "on" : ""} onClick={() => setForm({ ...form, dir: 1 })}>{tr("Купих")}</button><button type="button" className={form.dir < 0 ? "on" : ""} onClick={() => setForm({ ...form, dir: -1 })}>{tr("Залог на спад")}</button></div></div>
          </div>
          <p className="faint" style={{ fontSize: 13 }}>{tr("Цената е във валутата на борсата (за Tesla: долари, за Лондон: паундове). При Forex броят е в единици: 0.01 лот = 1000.")}</p>
          {error && <div className="warn-box" role="alert">{tr(error)}</div>}
          <button className="btn" disabled={busy || !form.symbol}>{busy ? tr("Записвам…") : tr("Запази")}</button> <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>{tr("Отказ")}</button>
        </form>
      )}

      {failed && <div className="warn-box" style={{ marginBottom: 20 }}>{tr("Не успях да заредя данните. Ще опитам пак след минута.")}</div>}
      {!p && !failed && <div className="panel skeleton" style={{ height: 160 }} />}
      {p && !p.rows.length && !form && <div className="none" style={{ marginBottom: 28 }}><div className="none-h">{tr("Още няма нищо")}</div><p>{tr("Добави първата си покупка и ще виждаш печалбата на живо. Записът остава на този компютър.")}</p></div>}

      {p && p.rows.length > 0 && <>
        <section className="grid g-3" style={{ marginBottom: 20 }}>
          <div className="panel panel-pad"><div className="stat-label">{tr("Струват сега")}</div><div className="stat-value num">{money2(p.value, c)}</div><div className="stat-sub">{tr("на вход: ")}{money2(p.cost, c)}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Печалба / загуба")}</div><div className={`stat-value num ${cls(p.pl)}`}>{p.pl > 0 ? "+" : ""}{money2(p.pl, c)}</div><div className="stat-sub">{fmtPct(p.plPct)} {tr(" · без такси, по днешния валутен курс")}</div></div>
          <div className="panel panel-pad"><div className="stat-label">{tr("Ако всички стигнат стопа ")}<Tip k="risk" /></div><div className="stat-value num">{p.risk ? money2(-p.risk, c) : "—"}</div><div className="stat-sub">{p.noStop ? tr`${p.noStop} без стоп, не са в сметката` : tr("от сегашната стойност")}</div></div>
        </section>
        {p.heavy.map((h) => <div className="warn-box" key={h.name}>⚠ {tr(h.name)} {tr(" е ")}{(h.share * 100).toFixed(0)}{tr("% от инвестициите ти. Над 20% в едно нещо е голям риск.")}</div>)}
        {p.failed > 0 && <div className="warn-box">{tr("За ")}{p.failed} {tr(" от позициите няма цена в момента. Те не са в сбора.")}</div>}

        <section className="panel panel-pad" style={{ margin: "20px 0 28px" }}>
          <div className="scroll" style={{ overflowX: "auto", maxHeight: "none" }}>
            <table className="table num">
              <thead><tr><th>{tr("Актив")}</th><th className="r">{tr("Купено на")}</th><th className="r">{tr("Сега")}</th><th className="r">{tr("Брой")}</th><th className="r">{tr("Печалба")}</th><th className="r">{tr("Дял")}</th><th className="r">{tr("Стоп / цел")}</th><th /></tr></thead>
              <tbody>{p.rows.map((r) => (
                <tr key={r.id}>
                  <td className="sym-cell"><Link href={`/asset/${encodeURIComponent(r.symbol)}`}><b>{tr(r.name)}</b></Link><span>{r.dir < 0 ? tr("залог на спад · ") : ""}{new Date(r.date).toLocaleDateString(tr("bg-BG"))}</span></td>
                  <td className="r">{pr(r, r.price)}</td><td className="r">{pr(r, r.now)}</td><td className="r">{r.qty.toLocaleString("en-US", { maximumFractionDigits: 8 })}</td>
                  <td className={`r ${cls(r.pl)}`}>{r.pl === null ? "—" : <>{r.pl > 0 ? "+" : ""}{money2(r.pl, c)}<br /><span style={{ fontSize: 12 }}>{fmtPct(r.plPct)}</span></>}</td>
                  <td className="r">{(r.share * 100).toFixed(0)}%</td><td className="r">{pr(r, r.stop)} / {pr(r, r.target)}</td>
                  <td className="r" style={{ whiteSpace: "nowrap" }}>{ask === r.id
                    ? <><button className="btn-link down" onClick={() => remove(r.id)}>{tr("Да, изтрий")}</button> <button className="btn-link" onClick={() => setAsk(null)}>{tr("Не")}</button></>
                    : <><button className="btn-link" onClick={() => edit(r)}>{tr("Промени")}</button> <button className="btn-link" onClick={() => setAsk(r.id)}>{tr("Изтрий")}</button></>}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <div className="faint" style={{ fontSize: 13, marginTop: 12 }}>{p.classes.map((x) => `${tr(CLASS_LABEL[x.cls])} ${(x.share * 100).toFixed(0)}%`).join(" · ")}</div>
        </section>
      </>}

      <section className="panel panel-pad">
        <div className="panel-title"><h2>{tr("Известия")}</h2><Link className="hint" href="/settings">{tr("Настройки")}</Link></div>
        {alerts.length ? alerts.slice(0, 15).map((a) => <div className="idea" key={a.id}><div className="idea-top"><Link href={a.path}><b>{lang === "en" && a.en ? a.en.title : a.title}</b></Link><span className="faint" style={{ fontSize: 12 }}>{timeAgo(a.at, tr)}</span></div><p>{lang === "en" && a.en ? a.en.body : a.body}</p></div>)
          : <p className="muted" style={{ margin: 0 }}>{tr("Още няма. Ще ти пиша, когато цена стигне твоя стоп или цел, до 3 дни преди отчет или при нов надежден сигнал. Проверявам на 5 минути, докато приложението е пуснато.")}</p>}
      </section>
      <p className="footer">{tr("AURUM не купува и не продава вместо теб. Стопът тук само те известява. Сложи го и при брокера си.")}</p>
    </main>
  );
}
