// Honest test of two SEC signals: the price reaction to earnings (8-K item 2.02) and insider open-market buys (Form 4, code P).
// Run from the aurum folder: node research/sec.cjs   (needs the SEC email in data/settings.json)
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const root = process.cwd(), ts = require(path.join(root, "node_modules/typescript"));
const mods = new Map();
function load(file) {
  if (mods.has(file)) return mods.get(file).exports;
  const m = { exports: {} }; mods.set(file, m);
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: "commonjs", target: "es2022", esModuleInterop: true } }).outputText;
  new Function("require", "exports", "module", js)((n) => {
    if (n === "server-only") return {};
    if (n.startsWith(".")) { const b = path.resolve(path.dirname(file), n); for (const f of [b + ".ts", b + "/index.ts"]) if (fs.existsSync(f)) return load(f); }
    return require(n);
  }, m.exports, m);
  return m.exports;
}
const SEC = load(path.join(root, "lib/sec.ts")), { UNIVERSE } = load(path.join(root, "lib/universe.ts"));
const CACHE = path.join(root, "data", "prices15"); fs.mkdirSync(CACHE, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const COST = 0.001, OOS = Math.floor(Date.parse("2019-06-01") / 864e5), FROM = Math.floor(Date.parse("2012-01-01") / 864e5);
const MON = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
const fdate = (t) => { const m = /^(\d{2})-([A-Z]{3})-(\d{4})$/.exec(t || ""); return m ? Math.floor(Date.UTC(+m[3], MON[m[2]], +m[1]) / 864e5) : Math.floor(Date.parse(t) / 864e5); };
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);

async function history(symbol) {
  const f = path.join(CACHE, symbol.replace(/[^\w.-]/g, "_") + ".json");
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=15y&interval=1d`, { headers: { "User-Agent": UA } });
      if (r.status === 404) return null;
      const d = (await r.json()).chart.result[0], q = d.indicators.quote[0], adj = d.indicators.adjclose?.[0]?.adjclose, c = [];
      for (let i = 0; i < d.timestamp.length; i++) {
        const cl = q.close[i]; if (cl == null || q.open[i] == null || cl <= 0 || q.open[i] <= 0) continue;
        const k = adj && adj[i] ? adj[i] / cl : 1;
        c.push([Math.floor(d.timestamp[i] / 86400), q.open[i] * k, cl * k]);
      }
      fs.writeFileSync(f, JSON.stringify(c));
      return c;
    } catch { await new Promise((r) => setTimeout(r, 3000)); }
  }
  return null;
}

/** Monthly-clustered mean with a 99% interval: months are roughly independent, single trades are not. */
function stat(list) {
  if (list.length < 20) return null;
  const by = new Map();
  for (const x of list) { const k = Math.floor(x.day / 30.44); (by.get(k) || by.set(k, []).get(k)).push(x.r); }
  const m = [...by.values()].map((a) => a.reduce((s, v) => s + v, 0) / a.length), n = m.length, mean = m.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(m.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1));
  const tradeMean = list.reduce((s, x) => s + x.r, 0) / list.length;
  return { n: list.length, months: n, mean: tradeMean, lo: mean - 2.576 * sd / Math.sqrt(n), hi: mean + 2.576 * sd / Math.sqrt(n), hit: list.filter((x) => x.r > 0).length / list.length };
}
const pct = (x, d = 2) => (x * 100).toFixed(d) + "%";
const row = (name, s) => s ? `${name.padEnd(34)} n=${String(s.n).padStart(6)}  net ${pct(s.mean).padStart(7)}  99%: ${pct(s.lo).padStart(7)} .. ${pct(s.hi).padStart(7)}  better ${pct(s.hit, 0)}  ${s.lo > 0 ? "PROVEN" : ""}` : `${name.padEnd(34)} too few`;

(async () => {
  // 1. Universe: today's S&P 500 plus the US stocks in AURUM. Only companies listed today: survivorship bias, stated in the report.
  const csv = JSON.parse(fs.readFileSync(path.join(root, "data/sp500.json"), "utf8")).trim().split(/\r?\n/);
  const today = csv[csv.length - 1].slice(11).replace(/"/g, "").split(",");
  const app = UNIVERSE.filter((u) => u.cls === "stock" && !u.symbol.includes(".")).map((u) => u.symbol);
  const ciks = await SEC.cikMap();
  const names = [...new Set([...today, ...app].map((s) => s.replace(/\./g, "-")))].filter((s) => ciks.has(s));
  log("universe", names.length);
  const spy = await history("SPY"), days = spy.map((c) => c[0]), at = new Map(days.map((d, i) => [d, i]));
  const px = new Map();
  let k = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (k < names.length) { const s = names[k++]; const c = await history(s); if (!c || c.length < 300) continue;
    const o = new Float64Array(days.length).fill(NaN), cl = new Float64Array(days.length).fill(NaN);
    for (const [d, op, c2] of c) { const i = at.get(d); if (i !== undefined) { o[i] = op; cl[i] = c2; } }
    px.set(s, { o, c: cl }); } }));
  log("prices", px.size);
  const so = Float64Array.from(spy, (c) => c[1]), sc = Float64Array.from(spy, (c) => c[2]);
  // Trade from the open of day i to the close of day j, minus SPY over the same time, minus costs.
  const excess = (p, i, j) => j < days.length && p.o[i] > 0 && p.c[j] > 0 ? (p.c[j] / p.o[i] - 1) - (sc[j] / so[i] - 1) - COST : NaN;

  // 2. Earnings: reaction from the last close before the news to the close of the first full day after it.
  const ev = [];
  let done = 0;
  for (const s of names) {
    const p = px.get(s); if (!p) continue;
    let list; try { list = await SEC.earningsDates(ciks.get(s), 0); } catch (e) { log("skip", s, e.message); continue; }
    for (const e of list) {
      const d = Math.floor(Date.parse(e.accepted.slice(0, 10) + "T00:00:00Z") / 864e5), hm = Number(e.accepted.slice(11, 13)) * 60 + Number(e.accepted.slice(14, 16));
      if (d < FROM) continue;
      const r = SEC.reactionDay(e.accepted, days); if (r == null) continue;
      const ri = at.get(r), bi = hm >= 16 * 60 ? days.findLastIndex((x) => x <= d) : days.findLastIndex((x) => x < d);
      if (ri == null || bi < 0 || ri + 1 >= days.length || !(p.c[bi] > 0 && p.c[ri] > 0)) continue;
      const react = (p.c[ri] / p.c[bi] - 1) - (sc[ri] / sc[bi] - 1);
      ev.push({ s, day: days[ri + 1], react, f: Object.fromEntries([5, 20, 60].map((H) => [H, excess(p, ri + 1, ri + H)])) });
    }
    if (++done % 50 === 0) log("earnings", done, ev.length);
  }
  const groups = [["big drop (below -5%)", (x) => x < -0.05, -1], ["drop (-5% to -2%)", (x) => x >= -0.05 && x < -0.02, -1], ["calm (-2% to +2%)", (x) => Math.abs(x) <= 0.02, 1], ["rise (+2% to +5%)", (x) => x > 0.02 && x <= 0.05, 1], ["big rise (above +5%)", (x) => x > 0.05, 1]];
  const out = { earnings: {}, insider: {} };
  console.log(`\nEARNINGS REACTION vs S&P 500 afterwards, net of 0.1% cost. Drops are tested as short sales (profit when they keep falling).`);
  for (const [period, keep] of [["2012-2019 (before)", (e) => e.day < OOS], ["2019-2026 (test)", (e) => e.day >= OOS]]) {
    console.log(`\n${period}`);
    for (const H of [5, 20, 60]) for (const [g, f, dir] of groups) {
      const s = stat(ev.filter((e) => keep(e) && f(e.react) && Number.isFinite(e.f[H])).map((e) => ({ day: e.day, r: dir * (e.f[H] + COST) - COST })));
      console.log(row(`${H}d ${g}`, s)); (out.earnings[period] ??= {})[`${H} ${g}`] = s;
    }
  }

  // 3. Insider buys from SEC's quarterly Form 3/4/5 data sets.
  const cikTo = new Map([...ciks].filter(([s]) => px.has(s)).map(([s, c]) => [c, s]));
  const buys = [], tar = "C:/Windows/System32/tar.exe", dir = path.join(SEC.SEC_DIR, "insider");
  fs.mkdirSync(dir, { recursive: true });
  for (let y = 2012; y <= 2026; y++) for (let q = 1; q <= 4; q++) {
    const name = `${y}q${q}`, f = path.join(dir, name + ".json");
    if (!fs.existsSync(f)) {
      let zip; try { zip = await SEC.secFetch(`https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/${name}_form345.zip`, 300_000); } catch (e) { log("no", name, e.message.slice(0, 40)); continue; }
      const tmp = path.join(dir, "tmp-" + name); fs.mkdirSync(tmp, { recursive: true });
      fs.writeFileSync(path.join(tmp, "a.zip"), zip);
      spawnSync(tar, ["-xf", "a.zip", "SUBMISSION.tsv", "NONDERIV_TRANS.tsv", "REPORTINGOWNER.tsv"], { cwd: tmp });
      const read = (n) => { const L = fs.readFileSync(path.join(tmp, n), "utf8").split(/\r?\n/), h = L[0].split("\t"); return L.slice(1).filter(Boolean).map((l) => { const v = l.split("\t"), o = {}; h.forEach((k, i) => (o[k] = v[i])); return o; }); };
      const sub = new Map(read("SUBMISSION.tsv").map((r) => [r.ACCESSION_NUMBER, r])), own = new Map();
      for (const r of read("REPORTINGOWNER.tsv")) (own.get(r.ACCESSION_NUMBER) || own.set(r.ACCESSION_NUMBER, []).get(r.ACCESSION_NUMBER)).push(r);
      const rows = [];
      for (const t of read("NONDERIV_TRANS.tsv")) {
        if (t.TRANS_CODE !== "P" || t.TRANS_ACQUIRED_DISP_CD !== "A") continue;
        const s = sub.get(t.ACCESSION_NUMBER); if (!s || !/^4/.test(s.DOCUMENT_TYPE)) continue;
        const o = own.get(t.ACCESSION_NUMBER) || [], rel = o.map((x) => x.RPTOWNER_RELATIONSHIP || "").join(",");
        if (!/Director|Officer/i.test(rel)) continue;
        rows.push({ cik: Number(s.ISSUERCIK), filed: fdate(s.FILING_DATE), who: o.map((x) => x.RPTOWNERCIK).join(","), officer: /Officer/i.test(rel),
          shares: Number(t.TRANS_SHARES) || 0, price: Number(t.TRANS_PRICEPERSHARE) || 0, after: Number(t.SHRS_OWND_FOLLWNG_TRANS) || 0 });
      }
      fs.writeFileSync(f, JSON.stringify(rows));
      fs.rmSync(tmp, { recursive: true, force: true });
      log("insider", name, rows.length);
    }
    for (const r of JSON.parse(fs.readFileSync(f, "utf8"))) if (cikTo.has(r.cik) && Number.isFinite(r.filed)) buys.push({ ...r, s: cikTo.get(r.cik) });
  }
  // One event per company per 30 days, on the day the buy became public. A cluster is 3+ different insiders within 30 days.
  const by = new Map();
  for (const b of buys) (by.get(b.s) || by.set(b.s, []).get(b.s)).push(b);
  const ins = [];
  for (const [s, list] of by) {
    list.sort((a, b) => a.filed - b.filed);
    const p = px.get(s); let lastAny = -1e9, lastCl = -1e9, lastBig = -1e9;
    for (let i = 0; i < list.length; i++) {
      const b = list[i], value = b.shares * b.price; if (value < 10_000) continue;
      const ei = days.findIndex((d) => d > b.filed); if (ei < 0) continue;
      const win = list.filter((x) => x.filed <= b.filed && x.filed > b.filed - 30 && x.shares * x.price >= 10_000);
      const people = new Set(win.map((x) => x.who)).size, big = value >= 100_000 && b.after > 0 && b.shares / b.after >= 0.2;
      const f = Object.fromEntries([20, 60, 120].map((H) => [H, excess(p, ei, ei + H - 1)]));
      const add = (kind) => ins.push({ s, kind, day: days[ei], f, officer: b.officer });
      if (b.filed - lastAny >= 30) { add("any"); lastAny = b.filed; }
      if (people >= 3 && b.filed - lastCl >= 30) { add("cluster"); lastCl = b.filed; }
      if (big && b.filed - lastBig >= 30) { add("big"); lastBig = b.filed; }
    }
  }
  const kinds = [["any buy by an officer or director", "any"], ["cluster: 3+ insiders in 30 days", "cluster"], ["big: $100k+ and 20%+ of holdings", "big"]];
  console.log(`\nINSIDER BUYS vs S&P 500 afterwards, bought at the next open after the filing, net of 0.1% cost.`);
  for (const [period, keep] of [["2012-2019 (before)", (e) => e.day < OOS], ["2019-2026 (test)", (e) => e.day >= OOS]]) {
    console.log(`\n${period}`);
    for (const H of [20, 60, 120]) for (const [g, kind] of kinds) {
      const s = stat(ins.filter((e) => keep(e) && e.kind === kind && Number.isFinite(e.f[H])).map((e) => ({ day: e.day, r: e.f[H] })));
      console.log(row(`${H}d ${g}`, s)); (out.insider[period] ??= {})[`${H} ${kind}`] = s;
    }
  }
  // Baseline: any stock in the same list, bought on a random day, held as long. Shows how much of the result is survivorship.
  const base = {};
  for (const H of [5, 20, 60, 120]) { const l = []; for (const [, p] of px) for (let i = days.findIndex((d) => d >= OOS); i + H < days.length; i += 21) { const r = excess(p, i, i + H - 1); if (Number.isFinite(r)) l.push({ day: days[i], r }); } base[H] = stat(l); console.log(row(`baseline ${H}d, any stock, test period`, base[H])); }
  out.base = base; out.universe = px.size; out.events = { earnings: ev.length, insider: ins.length };
  fs.writeFileSync(path.join(root, "data", "sec-result.json"), JSON.stringify(out, null, 1));
})();
