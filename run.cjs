/**
 * Пуска AURUM и го вдига пак, ако спре. Сайтът слуша само на този компютър (порт 3000).
 * Ако в „Настройки“ е включен телефонът и има парола, отваря и врата за домашната мрежа (порт 3001).
 *   node run.cjs           пуска и отваря браузъра
 *   node run.cjs --hidden  пуска без браузър (при влизане в Windows)
 */
const http = require("node:http"), net = require("node:net"), fs = require("node:fs"), path = require("node:path"), { spawn } = require("node:child_process");
const { createHmac, randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const ROOT = __dirname, DATA = path.join(ROOT, "data"), PORT = 3000, DOOR = Number(process.env.AURUM_DOOR_PORT) || 3001;
const DAYS = 30, MAX_BODY = 1e6;

// ---------- вратата за телефона ----------
function readPhone() {
  try { const p = JSON.parse(fs.readFileSync(path.join(DATA, "settings.json"), "utf8")).phone; return p && p.on && p.hash && p.salt && p.secret ? p : null; } catch { return null; }
}
/** Само домашна мрежа (или личната мрежа на Tailscale). Адреси от интернет се отказват. */
function isPrivate(a) {
  const ip = String(a || "").replace(/^::ffff:/, "");
  if (ip === "127.0.0.1" || ip === "::1") return true;
  const [x, y] = ip.split(".").map(Number);
  return net.isIPv4(ip) && (x === 10 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 100 && y >= 64 && y <= 127));
}
const sign = (secret, v) => createHmac("sha256", secret).update(v).digest("hex");
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const ticket = (secret) => { const v = `${Date.now() + DAYS * 864e5}.${randomBytes(8).toString("hex")}`; return `${v}.${sign(secret, v)}`; };
function valid(secret, cookie) {
  const c = /(?:^|;\s*)aurum=([\w.]+)/.exec(cookie || "")?.[1]?.split(".") || [];
  return c.length === 3 && Number(c[0]) > Date.now() && same(c[2], sign(secret, `${c[0]}.${c[1]}`));
}
const english = (h) => { const c = /(?:^|;\s*)aurum-lang=(bg|en)/.exec(h.cookie || "")?.[1]; return c ? c === "en" : !/\bbg\b/i.test(h["accept-language"] || ""); };
const page = (msg = "", en = false) => `<!doctype html><html lang="${en ? "en" : "bg"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AURUM</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070708;color:#ece8df;font:16px system-ui}form{width:min(320px,86vw);padding:32px;border:1px solid rgba(212,175,55,.25);border-radius:18px;background:#141316}h1{margin:0 0 20px;font:500 34px Georgia,serif;letter-spacing:.2em;color:#d4af37}input,button{width:100%;box-sizing:border-box;padding:14px;border-radius:12px;font:inherit}input{background:#0d0d10;border:1px solid rgba(255,255,255,.15);color:inherit;margin:8px 0 14px}button{border:0;background:#d4af37;color:#141316;font-weight:700}p{color:#e8737d}</style>
<form method="post" action="/login"><h1>AURUM</h1><label>${en ? "Password" : "Парола"}<input type="password" name="password" autocomplete="current-password" autofocus required></label><button>${en ? "Sign in" : "Влез"}</button>${msg ? `<p role="alert">${msg}</p>` : ""}</form></html>`;

function createDoor(getPhone = readPhone, target = { host: "localhost", port: PORT }) {
  const fails = new Map(); let all = [];
  const recent = (l) => l.filter((t) => Date.now() - t < 10 * 60_000);
  const server = http.createServer((req, res) => {
    const ip = req.socket.remoteAddress, phone = getPhone(), en = english(req.headers), lang = /(?:^|;\s*)(aurum-lang=(?:bg|en))/.exec(req.headers.cookie || "")?.[1];
    const html = (code, body, h = {}) => { res.writeHead(code, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", ...h }); res.end(body); };
    const deny = (code, error) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify({ error })); };
    if (!phone || !isPrivate(ip)) return req.socket.destroy();
    const origin = req.headers.origin;
    if (!["GET", "HEAD"].includes(req.method) && origin && origin !== "null" && origin !== `http://${req.headers.host}`) return deny(403, en ? "Request from another site" : "Чужда страница");
    const url = (req.url || "/").split("?")[0];
    if (url === "/login" && req.method === "POST") {
      const mine = recent(fails.get(ip) || []); all = recent(all);
      if (mine.length >= 5 || all.length >= 30) { req.resume(); return html(429, page(en ? "Too many attempts. Wait 10 minutes." : "Твърде много опити. Изчакай 10 минути.", en)); }
      // броим опита преди проверката, за да не минат много наведнъж
      const now = Date.now(); fails.set(ip, [...mine, now]); all.push(now);
      let body = "";
      req.on("data", (d) => { body += d; if (body.length > 2000) req.destroy(); });
      req.on("end", () => scrypt(new URLSearchParams(body).get("password") || "", phone.salt, 64, (e, h) => {
        if (e || !same(h.toString("hex"), phone.hash)) return html(401, page(en ? "Wrong password." : "Грешна парола.", en));
        fails.delete(ip); all = all.filter((t) => t !== now);
        html(303, "", { Location: "/", "Set-Cookie": `aurum=${ticket(phone.secret)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${DAYS * 86400}` });
      }));
      return;
    }
    if (!valid(phone.secret, req.headers.cookie)) { req.resume(); return url.startsWith("/api/") ? deny(401, en ? "Sign in again" : "Влез отново") : html(url === "/login" || url === "/" ? 200 : 401, page("", en)); }
    // От телефона се променят само инвестициите. Паролата, ключът за Telegram и достъпът: само от компютъра
    if (!["GET", "HEAD"].includes(req.method) && url !== "/api/portfolio" && url !== "/api/analyze") { req.resume(); return deny(403, en ? "This can only be changed on the computer." : "Това се променя само от компютъра."); }
    if (Number(req.headers["content-length"]) > MAX_BODY) return deny(413, en ? "Request too large" : "Твърде голяма заявка");
    const headers = { ...req.headers, host: `localhost:${target.port}` };
    for (const h of ["origin", "referer", "cookie", "connection", "upgrade", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto"]) delete headers[h];
    if (lang) headers.cookie = lang;
    const up = http.request({ ...target, path: req.url, method: req.method, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on("error", () => { if (!res.headersSent) deny(502, en ? "AURUM is still starting. Try again shortly." : "AURUM още се пуска. Опитай пак след малко."); else res.destroy(); });
    res.on("close", () => up.destroy());
    req.pipe(up);
  });
  server.headersTimeout = 10_000; server.requestTimeout = 30_000;
  return server;
}
module.exports = { createDoor, isPrivate };
if (require.main !== module) return;

// ---------- пускане ----------
const hidden = process.argv.includes("--hidden");
const open = () => { if (!hidden) spawn("cmd", ["/c", "start", "", `http://localhost:${PORT}`], { stdio: "ignore", windowsHide: true }); };
const answers = () => new Promise((ok) => { const s = net.connect({ port: PORT, host: "localhost" }, () => { s.destroy(); ok(true); }); s.on("error", () => ok(false)); });
(async () => {
  if (await answers()) { console.log("AURUM вече работи / is already running."); return open(); }
  fs.mkdirSync(DATA, { recursive: true });
  const pid = path.join(DATA, "run.pid"), file = path.join(DATA, "server.log");
  fs.writeFileSync(pid, String(process.pid));
  const log = fs.openSync(file, "w");
  let child, stop = false, crashes = [];
  const start = () => {
    child = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-H", "localhost", "-p", String(PORT)], { cwd: ROOT, stdio: ["ignore", log, log], windowsHide: true });
    child.on("exit", (c) => {
      if (stop) return;
      crashes = [...crashes.filter((t) => Date.now() - t < 10 * 60_000), Date.now()];
      if (crashes.length > 5) { console.error(`AURUM спря ${crashes.length} пъти. Виж data\\server.log`); process.exit(1); }
      console.error(`Спря с код ${c}. Пускам пак.`); setTimeout(start, 3000);
    });
  };
  start();
  const bye = () => { stop = true; child?.kill(); process.exit(0); };
  process.on("SIGINT", bye); process.on("SIGTERM", bye);
  let door = null;
  const watch = () => {
    const want = !!readPhone();
    if (want && !door) { door = createDoor(); door.on("error", (e) => { console.error("Телефон:", e.message); door = null; }); door.listen(DOOR, "0.0.0.0", () => console.log(`Телефон: порт ${DOOR}`)); }
    if (!want && door) { door.close(); door.closeAllConnections(); door = null; }
  };
  watch(); setInterval(watch, 3000);
  for (let i = 0; i < 60 && !(await answers()); i++) await new Promise((r) => setTimeout(r, 500));
  console.log(`AURUM работи на http://localhost:${PORT}. Не затваряй този прозорец / keep this window open.`);
  open();
})();
