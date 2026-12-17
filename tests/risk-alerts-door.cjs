// Offline checks: position size, alert levels, and the phone door (on 127.0.0.1 with a throwaway password).
const fs = require("fs"), path = require("path"), http = require("http"), crypto = require("crypto"), root = path.join(__dirname,".."), ts = require(path.join(root, "node_modules/typescript"));
const load = (f) => { const m = { exports: {} }; new Function("exports", "module", "require", ts.transpileModule(fs.readFileSync(path.join(root, f), "utf8"), { compilerOptions: { module: "commonjs", target: "es2022" } }).outputText)(m.exports, m, require); return m.exports; };
const ok = (n, c, x = "") => console.log(c ? "PASS" : "FAIL", n, c ? "" : x), near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const { positionSize: P } = load("lib/sizing.ts"), { touched: T } = load("lib/alertRules.ts"), { createDoor, isPrivate } = require(path.join(root, "run.cjs"));

let r = P({ cls: "stock", account: 10000, riskPct: 1, entry: 100, stop: 95, rate: 1 });
ok("stock: 1% of 10000 with a 5 stop = 20 shares", r.qty === 20 && near(r.risk, 100) && !r.big, JSON.stringify(r));
r = P({ cls: "stock", account: 1000, riskPct: 1, entry: 300, stop: 270, rate: 0.9 }); ok("stock: part of a share, risk still at most 1%", r.fractional && r.qty === 0.37 && r.risk <= 10, JSON.stringify(r));
r = P({ cls: "stock", account: 1000, riskPct: 5, entry: 100, stop: 99, rate: 1 }); ok("stock: never more than the account", r.capped && r.value <= 1000 && r.big);
r = P({ cls: "forex", account: 10000, riskPct: 1, entry: 1.1, stop: 1.09, rate: 1 }); ok("forex: 100 risk / 0.01 = 10000 units = 0.1 lot", r.qty === 10000 && near(r.lots, 0.1) && near(r.risk, 100) && r.leverage, JSON.stringify(r));
r = P({ cls: "crypto", account: 1000, riskPct: 1, entry: 45000, stop: 43000, rate: 0.9 }); ok("crypto: fraction, risk at most 1%", r.qty > 0 && r.risk <= 10 && r.risk > 9.9, JSON.stringify(r));
r = P({ cls: "stock", account: 10000, riskPct: 1, entry: 100, stop: 105, rate: 1 }); ok("short: direction", r.dir === -1 && r.qty === 20);
ok("bad input gives nothing", P({ cls: "stock", account: NaN, riskPct: 1, entry: 1, stop: 2, rate: 1 }) === null && P({ cls: "stock", account: 1, riskPct: 1, entry: 2, stop: 2, rate: 1 }) === null);

const pos = { dir: 1, stop: 90, target: 110, checked: 1000 };
ok("alert: old low before purchase is ignored", !T(pos, [{ t: 900, h: 120, l: 50 }], 100, 2000).stop);
ok("alert: low between checks is caught", T(pos, [{ t: 1500, h: 100, l: 89 }], 100, 2000).stop);
ok("alert: target", T(pos, [{ t: 1500, h: 111, l: 99 }], 100, 2000).target && !T(pos, [], 100, 2000).target);
ok("alert: short is mirrored", T({ ...pos, dir: -1, stop: 110, target: 90 }, [{ t: 1500, h: 111, l: 99 }], 100, 2000).stop);
ok("alert: nothing new, nothing sent", !T(pos, [], 80, 900).stop);

ok("door: internet addresses are refused", !isPrivate("8.8.8.8") && !isPrivate("172.32.0.1") && !isPrivate("100.128.0.1") && !isPrivate("2a00::1") && isPrivate("::ffff:192.168.1.5") && isPrivate("100.100.1.1"));
(async () => {
  let got = null;
  const app = http.createServer((q, s) => { got = q; s.end("APP"); }).listen(0, "127.0.0.1"); await new Promise((x) => app.once("listening", x));
  const salt = "aa", pw = crypto.randomBytes(9).toString("hex");
  let phone = { on: true, salt, hash: crypto.scryptSync(pw, salt, 64).toString("hex"), secret: "s1" };
  const door = createDoor(() => phone, { host: "127.0.0.1", port: app.address().port }).listen(0, "127.0.0.1"); await new Promise((x) => door.once("listening", x));
  const port = door.address().port;
  const ask = (p, o = {}) => new Promise((done) => { const q = http.request({ host: "127.0.0.1", port, path: p, method: o.method || "GET", headers: o.headers || {}, agent: false }, (s) => { let b = ""; s.on("data", (d) => (b += d)); s.on("end", () => done({ code: s.statusCode, body: b, h: s.headers })); }); q.on("error", () => done({ code: 0 })); q.end(o.body); });
  const login = (p) => ask("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "password=" + p });
  ok("door: no cookie, no data", (await ask("/api/portfolio")).code === 401 && got === null);
  ok("door: page asks for a password", /password/.test((await ask("/")).body) && got === null);
  ok("door: wrong password refused", (await login("nope")).code === 401);
  const l = await login(pw), cookie = (l.h["set-cookie"] || [""])[0].split(";")[0];
  ok("door: right password, safe cookie", l.code === 303 && /HttpOnly; SameSite=Strict/.test(l.h["set-cookie"][0]));
  ok("door: cookie opens the app, not passed on", (await ask("/", { headers: { cookie, "x-forwarded-for": "1.1.1.1" } })).body === "APP" && !got.headers.cookie && !got.headers["x-forwarded-for"] && /^localhost:/.test(got.headers.host));
  ok("door: forged cookie refused", (await ask("/api/portfolio", { headers: { cookie: cookie.slice(0, -2) + "00" } })).code === 401);
  got = null;
  for (const u of ["/api/settings", "/api/settings/", "/API/settings", "/api/settings?x=1"]) await ask(u, { method: "POST", headers: { cookie } });
  ok("door: settings cannot change from the phone", got === null);
  ok("door: odd spellings do not reach settings", (await ask("/api/%73ettings", { method: "POST", headers: { cookie } })).code === 403 && (await ask("//api/settings", { method: "POST", headers: { cookie } })).code === 403 && (await ask("/x/../api/settings", { method: "POST", headers: { cookie } })).code === 403);
  ok("door: other sites refused", (await ask("/api/portfolio", { method: "POST", headers: { cookie, origin: "http://evil.example" } })).code === 403);
  phone = { ...phone, secret: "s2" }; ok("door: new password signs everyone out", (await ask("/", { headers: { cookie } })).body !== "APP");
  for (let i = 0; i < 5; i++) await login("bad");
  ok("door: locks after repeated tries, even for the right one", (await login(pw)).code === 429);
  phone = null; ok("door: off means closed", (await ask("/")).code === 0);
  app.close(); door.close(); process.exit();
})();
