"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useState } from "react";
import type { PublicSettings } from "@/lib/settings";

type Reply = { error: string | null; settings?: PublicSettings; sent?: { windows: boolean; telegram: boolean } };
const post = (b: object): Promise<Reply> => fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => ({ error: "Няма връзка с приложението." }));

export default function SettingsPage() {
  const tr = useTr();
  const [s, setS] = useState<PublicSettings | null>(null), [msg, setMsg] = useState<{ where: string; text: string; ok: boolean } | null>(null);
  const [token, setToken] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [code, setCode] = useState("");
  const [account, setAccount] = useState(""), [risk, setRisk] = useState(""), [sec, setSec] = useState("");
  useEffect(() => {
    setCode(`AURUM-${(crypto.getRandomValues(new Uint32Array(1))[0] % 900000) + 100000}`);
    fetch("/api/settings").then((r) => r.json()).then((x: PublicSettings) => { setS(x); setAccount(String(x.account)); setRisk(String(x.risk)); }).catch(() => {});
  }, []);
  const go = async (where: string, b: object, ok: string) => {
    const r = await post(b);
    if (r.settings) setS(r.settings);
    setMsg({ where, ok: !r.error, text: r.error || ok });
    return !r.error;
  };
  const say = (w: string) => (msg?.where === w ? <p role="status" className={msg.ok ? "up" : "down"}>{tr(msg.text)}</p> : null);
  const test = async () => {
    const r = await post({ action: "test" }), list = [r.sent?.windows && "Windows", r.sent?.telegram && "Telegram"].filter(Boolean);
    setMsg({ where: "win", ok: !r.error && list.length > 0, text: r.error || (list.length ? tr`Изпратено: ${list.join(tr(" и "))}.` : tr("Нищо не се изпрати. Провери дали известията на Windows са включени.")) });
  };
  if (!s) return <main className="shell"><div className="panel skeleton" style={{ height: 300, marginTop: 50 }} /></main>;

  return (
    <main className="shell fade-in" style={{ maxWidth: 860 }}>
      <section className="today-hero" style={{ textAlign: "left", paddingBottom: 20 }}><h1>{tr("Настройки")}</h1></section>

      <section className="panel panel-pad" style={{ marginBottom: 20 }}>
        <div className="panel-title"><h2>{tr("Моите пари")}</h2></div>
        <div className="grid g-3">
          <div className="field"><label htmlFor="st-a">{tr("Колко имам за инвестиране")}</label><input id="st-a" inputMode="decimal" value={account} onChange={(e) => setAccount(e.target.value)} /></div>
          <div className="field"><label htmlFor="st-r">{tr("Риск на сделка, %")}</label><input id="st-r" inputMode="decimal" value={risk} onChange={(e) => setRisk(e.target.value)} /></div>
          <div className="field"><label>{tr("Валута")}</label><div className="tabs">{(["EUR", "USD"] as const).map((c) => <button key={c} className={s.currency === c ? "on" : ""} onClick={() => go("money", { currency: c }, tr("Запазено."))}>{c === "EUR" ? tr("Евро") : tr("Долари")}</button>)}</div></div>
        </div>
        <button className="btn" style={{ marginTop: 14 }} onClick={() => go("money", { account: Number(account.replace(",", ".")), risk: Number(risk.replace(",", ".")) }, tr("Запазено."))}>{tr("Запази")}</button>
        {say("money")}
      </section>

      <section className="panel panel-pad" style={{ marginBottom: 20 }}>
        <div className="panel-title"><h2>{tr("Известия в Windows")}</h2><button className={`btn ${s.windows ? "btn-ghost" : ""}`} onClick={() => go("win", { windows: !s.windows }, s.windows ? tr("Изключени.") : tr("Включени."))}>{s.windows ? tr("Изключи") : tr("Включи")}</button></div>
        <p className="muted" style={{ marginTop: 0 }}>{tr("Идват, когато цена стигне твоя стоп или цел, до 3 дни преди отчет и при нов надежден сигнал. Само докато AURUM е пуснат.")}</p>
        <button className="btn btn-ghost" onClick={test}>{tr("Пробвай")}</button>{say("win")}
      </section>

      <section className="panel panel-pad" style={{ marginBottom: 20 }}>
        <div className="panel-title"><h2>{tr("Известия в Telegram")}</h2>{s.telegram.ready && <button className={`btn ${s.telegram.on ? "btn-ghost" : ""}`} onClick={() => go("tg", { telegram: !s.telegram.on }, tr("Запазено."))}>{s.telegram.on ? tr("Изключи") : tr("Включи")}</button>}</div>
        {s.telegram.ready ? <p className="up" style={{ marginTop: 0 }}>{tr("✓ Свързан")}</p> : <p className="muted" style={{ marginTop: 0 }}>{tr("По избор, безплатно:")}</p>}
        <ol className="plain">
          <li>{tr("В Telegram намери ")}<b>@BotFather</b> {tr(" и му прати ")}<b>/newbot</b>{tr(". Измисли име.")}</li>
          <li>{tr("Той ти дава дълъг ключ. Копирай го тук. Не го показвай на никого.")}</li>
        </ol>
        <div className="field" style={{ margin: "12px 0" }}><label htmlFor="st-t">{tr("Ключ от BotFather")}</label><input id="st-t" type="password" autoComplete="off" value={token} placeholder={s.telegram.hasToken ? tr("запазен") : ""} onChange={(e) => setToken(e.target.value)} /></div>
        <button className="btn btn-ghost" disabled={!token} onClick={async () => { if (await go("tg", { token }, tr("Ключът е запазен. Сега направи стъпка 3."))) setToken(""); }}>{tr("Запази ключа")}</button>
        {s.telegram.hasToken && !s.telegram.ready && <><ol className="plain" start={3}><li>{tr("Отвори твоя нов бот и му прати точно това: ")}<b>{code}</b></li></ol><button className="btn" style={{ marginTop: 10 }} onClick={() => go("tg", { action: "link", code }, tr("Готово, свързан е!"))}>{tr("Изпратих го")}</button></>}
        {say("tg")}
      </section>

      <section className="panel panel-pad" style={{ marginBottom: 20 }}>
        <div className="panel-title"><h2>{tr("Данни от SEC")}</h2></div>
        <p className="muted" style={{ marginTop: 0 }}>{tr("За отчетите на американските фирми и за покупките на техните шефове AURUM тегли безплатни данни от SEC, американския регулатор. SEC иска имейл за връзка при проблем. Той отива само към SEC, пази се само на този компютър и не се качва в GitHub.")}</p>
        <p style={{ marginTop: 0 }}>{s.sec ? <>{tr("Сега: ")}<b>{s.sec}</b></> : <span className="down">{tr("Няма имейл. Без него AURUM не тегли нищо от SEC.")}</span>}</p>
        <form onSubmit={async (e) => { e.preventDefault(); if (await go("sec", { sec }, tr("Запазено."))) setSec(""); }} className="grid g-2" style={{ alignItems: "end" }}>
          <div className="field"><label htmlFor="st-sec">{tr("Имейл за SEC")}</label><input id="st-sec" type="email" autoComplete="email" value={sec} onChange={(e) => setSec(e.target.value)} /></div>
          <div><button className="btn">{tr("Запази")}</button></div>
        </form>
        {say("sec")}
      </section>

      <section className="panel panel-pad">
        <div className="panel-title"><h2>{tr("От телефона")}</h2>{s.phone.hasPassword && <button className={`btn ${s.phone.on ? "btn-ghost" : ""}`} onClick={() => go("ph", { phone: !s.phone.on }, s.phone.on ? tr("Изключено.") : tr("Включено. Изчакай 5 секунди."))}>{s.phone.on ? tr("Изключи") : tr("Включи")}</button>}</div>
        {s.phone.on ? <>
          <p style={{ marginTop: 0 }}>{tr("Отвори на телефона един от тези адреси:")}</p>
          <ul className="plain">{s.phone.urls.map((u) => <li key={u.url}><b className="gold-text" style={{ fontSize: 18 }}>{u.url}</b> · {/tailscale/i.test(u.name) ? tr("с Tailscale на телефона, отвсякъде") : tr("само в същия Wi-Fi")}</li>)}</ul>
        </> : <p className="muted" style={{ marginTop: 0 }}>{tr("Изключено е. ")}{s.phone.hasPassword ? "" : tr("Първо измисли парола, която не ползваш другаде.")}</p>}
        <form onSubmit={async (e) => { e.preventDefault(); if (pw !== pw2) return setMsg({ where: "ph", ok: false, text: tr("Двете пароли са различни.") }); if (await go("ph", { password: pw }, tr("Паролата е запазена. Сега натисни „Включи“."))) { setPw(""); setPw2(""); } }}>
          <div className="grid g-2">
            <div className="field"><label htmlFor="st-p">{s.phone.hasPassword ? tr("Нова парола") : tr("Парола")} {tr(" (поне 10 знака)")}</label><input id="st-p" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
            <div className="field"><label htmlFor="st-p2">{tr("Още веднъж")}</label><input id="st-p2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
          </div>
          <button className="btn btn-ghost" style={{ marginTop: 12 }} disabled={!pw}>{tr("Запази паролата")}</button>
        </form>
        {say("ph")}
        <ul className="plain" style={{ marginTop: 14 }}>
          <li>{tr("Windows може да попита дали да разреши Node.js. Разреши само за ")}<b>{tr("частни мрежи")}</b>{tr(". Домашният Wi-Fi трябва да е отбелязан в Windows като частна мрежа.")}</li>
          <li>{tr("В Wi-Fi връзката не е шифрована. Не я ползвай в кафе или хотел. С Tailscale е шифрована.")}</li>
          <li>{tr("Не отваряй порт в рутера. AURUM отказва адреси от интернет.")}</li>
        </ul>
      </section>
      <p className="footer">{tr("Всичко се пази само на този компютър, в папката data.")}</p>
    </main>
  );
}
