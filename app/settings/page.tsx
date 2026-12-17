"use client";
import { useEffect, useState } from "react";
import type { PublicSettings } from "@/lib/settings";

type Reply = { error: string | null; settings?: PublicSettings; sent?: { windows: boolean; telegram: boolean } };
const post = (b: object): Promise<Reply> => fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => ({ error: "Няма връзка с приложението." }));

export default function SettingsPage() {
  const [s, setS] = useState<PublicSettings | null>(null), [msg, setMsg] = useState<{ where: string; text: string; ok: boolean } | null>(null);
  const [token, setToken] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [code, setCode] = useState("");
  const [account, setAccount] = useState(""), [risk, setRisk] = useState("");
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
  const say = (w: string) => (msg?.where === w ? <p role="status" className={msg.ok ? "up" : "down"}>{msg.text}</p> : null);
  const test = async () => {
    const r = await post({ action: "test" }), list = [r.sent?.windows && "Windows", r.sent?.telegram && "Telegram"].filter(Boolean);
    setMsg({ where: "win", ok: !r.error && list.length > 0, text: r.error || (list.length ? `Изпратено: ${list.join(" и ")}.` : "Нищо не се изпрати. Провери дали известията на Windows са включени.") });
  };
  if (!s) return <main className="shell"><div className="panel skeleton" style={{ height: 300, marginTop: 50 }} /></main>;

  return (
    <main className="shell fade-in" style={{ maxWidth: 860 }}>
      <section className="today-hero" style={{ textAlign: "left", paddingBottom: 20 }}><h1>Настройки</h1></section>

      <section className="panel panel-pad" style={{ marginBottom: 20 }}>
        <div className="panel-title"><h2>Моите пари</h2></div>
        <div className="grid g-3">
          <div className="field"><label htmlFor="st-a">Колко имам за инвестиране</label><input id="st-a" inputMode="decimal" value={account} onChange={(e) => setAccount(e.target.value)} /></div>
          <div className="field"><label htmlFor="st-r">Риск на сделка, %</label><input id="st-r" inputMode="decimal" value={risk} onChange={(e) => setRisk(e.target.value)} /></div>
          <div className="field"><label>Валута</label><div className="tabs">{(["EUR", "USD"] as const).map((c) => <button key={c} className={s.currency === c ? "on" : ""} onClick={() => go("money", { currency: c }, "Запазено.")}>{c === "EUR" ? "Евро" : "Долари"}</button>)}</div></div>
        </div>
        <button className="btn" style={{ marginTop: 14 }} onClick={() => go("money", { account: Number(account.replace(",", ".")), risk: Number(risk.replace(",", ".")) }, "Запазено.")}>Запази</button>
        {say("money")}
      </section>

      <section className="panel panel-pad" style={{ marginBottom: 20 }}>
        <div className="panel-title"><h2>Известия в Windows</h2><button className={`btn ${s.windows ? "btn-ghost" : ""}`} onClick={() => go("win", { windows: !s.windows }, s.windows ? "Изключени." : "Включени.")}>{s.windows ? "Изключи" : "Включи"}</button></div>
        <p className="muted" style={{ marginTop: 0 }}>Идват, когато цена стигне твоя стоп или цел, до 3 дни преди отчет и при нов надежден сигнал. Само докато AURUM е пуснат.</p>
        <button className="btn btn-ghost" onClick={test}>Пробвай</button>{say("win")}
      </section>

      <section className="panel panel-pad" style={{ marginBottom: 20 }}>
        <div className="panel-title"><h2>Известия в Telegram</h2>{s.telegram.ready && <button className={`btn ${s.telegram.on ? "btn-ghost" : ""}`} onClick={() => go("tg", { telegram: !s.telegram.on }, "Запазено.")}>{s.telegram.on ? "Изключи" : "Включи"}</button>}</div>
        {s.telegram.ready ? <p className="up" style={{ marginTop: 0 }}>✓ Свързан</p> : <p className="muted" style={{ marginTop: 0 }}>По избор, безплатно:</p>}
        <ol className="plain">
          <li>В Telegram намери <b>@BotFather</b> и му прати <b>/newbot</b>. Измисли име.</li>
          <li>Той ти дава дълъг ключ. Копирай го тук. Не го показвай на никого.</li>
        </ol>
        <div className="field" style={{ margin: "12px 0" }}><label htmlFor="st-t">Ключ от BotFather</label><input id="st-t" type="password" autoComplete="off" value={token} placeholder={s.telegram.hasToken ? "запазен" : ""} onChange={(e) => setToken(e.target.value)} /></div>
        <button className="btn btn-ghost" disabled={!token} onClick={async () => { if (await go("tg", { token }, "Ключът е запазен. Сега направи стъпка 3.")) setToken(""); }}>Запази ключа</button>
        {s.telegram.hasToken && !s.telegram.ready && <><ol className="plain" start={3}><li>Отвори твоя нов бот и му прати точно това: <b>{code}</b></li></ol><button className="btn" style={{ marginTop: 10 }} onClick={() => go("tg", { action: "link", code }, "Готово, свързан е!")}>Изпратих го</button></>}
        {say("tg")}
      </section>

      <section className="panel panel-pad">
        <div className="panel-title"><h2>От телефона</h2>{s.phone.hasPassword && <button className={`btn ${s.phone.on ? "btn-ghost" : ""}`} onClick={() => go("ph", { phone: !s.phone.on }, s.phone.on ? "Изключено." : "Включено. Изчакай 5 секунди.")}>{s.phone.on ? "Изключи" : "Включи"}</button>}</div>
        {s.phone.on ? <>
          <p style={{ marginTop: 0 }}>Отвори на телефона един от тези адреси:</p>
          <ul className="plain">{s.phone.urls.map((u) => <li key={u.url}><b className="gold-text" style={{ fontSize: 18 }}>{u.url}</b> · {/tailscale/i.test(u.name) ? "с Tailscale на телефона, отвсякъде" : "само в същия Wi-Fi"}</li>)}</ul>
        </> : <p className="muted" style={{ marginTop: 0 }}>Изключено е. {s.phone.hasPassword ? "" : "Първо измисли парола, която не ползваш другаде."}</p>}
        <form onSubmit={async (e) => { e.preventDefault(); if (pw !== pw2) return setMsg({ where: "ph", ok: false, text: "Двете пароли са различни." }); if (await go("ph", { password: pw }, "Паролата е запазена. Сега натисни „Включи“.")) { setPw(""); setPw2(""); } }}>
          <div className="grid g-2">
            <div className="field"><label htmlFor="st-p">{s.phone.hasPassword ? "Нова парола" : "Парола"} (поне 10 знака)</label><input id="st-p" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
            <div className="field"><label htmlFor="st-p2">Още веднъж</label><input id="st-p2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
          </div>
          <button className="btn btn-ghost" style={{ marginTop: 12 }} disabled={!pw}>Запази паролата</button>
        </form>
        {say("ph")}
        <ul className="plain" style={{ marginTop: 14 }}>
          <li>Windows може да попита дали да разреши Node.js. Разреши само за <b>частни мрежи</b>. Домашният Wi-Fi трябва да е отбелязан в Windows като частна мрежа.</li>
          <li>В Wi-Fi връзката не е шифрована. Не я ползвай в кафе или хотел. С Tailscale е шифрована.</li>
          <li>Не отваряй порт в рутера. AURUM отказва адреси от интернет.</li>
        </ul>
      </section>
      <p className="footer">Всичко се пази само на този компютър, в папката data.</p>
    </main>
  );
}
