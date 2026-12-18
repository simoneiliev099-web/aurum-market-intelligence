// Out-of-sample backtest of the 1-day trades, before and after the protection rules.
// Run from the aurum folder: node research/day1.cjs
const fs = require("fs"), path = require("path");
const root = process.cwd(), ts = require(path.join(root, "node_modules/typescript"));
const mods = new Map();
function load(file) {
  if (mods.has(file)) return mods.get(file).exports;
  const m = { exports: {} }; mods.set(file, m);
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: "commonjs", target: "es2022" } }).outputText;
  new Function("require", "exports", "module", js)((n) => {
    if (n === "server-only") return {};
    if (n.startsWith(".")) { const b = path.resolve(path.dirname(file), n); for (const f of [b + ".ts", b + "/index.ts"]) if (fs.existsSync(f)) return load(f); }
    return require(n);
  }, m.exports, m);
  return m.exports;
}
const lib = (f) => load(path.join(root, "lib", f + ".ts"));
const { UNIVERSE } = lib("universe"), M = lib("model"), R = lib("risk");
const CACHE = path.join(root, "data", "prices10"); fs.mkdirSync(CACHE, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

async function history(symbol) {
  const f = path.join(CACHE, symbol.replace(/[^\w.-]/g, "_") + ".json");
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=10y&interval=1d`, { headers: { "User-Agent": UA } });
  const d = (await r.json()).chart.result[0], q = d.indicators.quote[0], adj = d.indicators.adjclose?.[0]?.adjclose, c = [];
  for (let i = 0; i < d.timestamp.length; i++) {
    const cl = q.close[i]; if (cl == null || q.open[i] == null || cl <= 0 || q.open[i] <= 0) continue;
    const k = adj && adj[i] ? adj[i] / cl : 1;
    c.push({ t: d.timestamp[i], o: q.open[i] * k, h: (q.high[i] ?? cl) * k, l: (q.low[i] ?? cl) * k, c: cl * k, v: q.volume?.[i] ?? 0 });
  }
  if (symbol.endsWith("=X")) for (let i = 0; i < c.length - 1; i++) { c[i].c = c[i + 1].o; c[i].h = Math.max(c[i].h, c[i].c); c[i].l = Math.min(c[i].l, c[i].c); }
  fs.writeFileSync(f, JSON.stringify(c));
  return c;
}

(async () => {
  const COST = { stock: 0.001, crypto: 0.003, forex: 0.0003, commodity: 0.0008, index: 0.0005 };
  const series = [];
  for (const u of UNIVERSE) { try { series.push({ symbol: u.symbol, cls: u.cls, candles: await history(u.symbol) }); } catch {} }
  series.sort((a, b) => a.symbol.localeCompare(b.symbol));
  const vix = await history("^VIX"), prep = M.prepare(series, vix), bySym = new Map(series.map((s) => [s.symbol, s.candles]));
  const FIRST = M.dayOf(Date.parse("2019-06-01") / 1000), today = M.dayOf(Date.now() / 1000), sig = new Map();
  for (const cls of ["stock", "crypto", "forex", "index", "commodity"]) {
    const g = prep.filter((o) => o.cls === cls), res = await M.learn(g, { horizon: 1, pooled: 3000, own: 3000, refit: 120 }, FIRST, today);
    g.forEach((o, k) => { for (const p of res[k].preds) { if (p.i + 1 >= o.close.length - 1) continue; const d = o.day[p.i]; (sig.get(d) || sig.set(d, []).get(d)).push({ o, i: p.i, diff: p.p - p.base }); } });
    console.error("learned", cls);
  }
  const variants = {
    "as now": { stop: 0, size: false, commodity: true },
    "no commodities": { stop: 0, size: false, commodity: false },
    "+ stop 1.5x range": { stop: 1.5, size: false, commodity: false },
    "+ stop 1.0x range": { stop: 1.0, size: false, commodity: false },
    "+ volatility size": { stop: 0, size: true, commodity: false },
    "stop 1.5x + size": { stop: 1.5, size: true, commodity: false },
    "stop 1.5x + size, no crypto": { stop: 1.5, size: true, commodity: false, crypto: false },
  };
  const out = [];
  for (const [name, v] of Object.entries(variants)) {
    let eq = 5000, peak = eq, dd = 0, n = 0, wins = 0, net = 0, stops = 0, worst = 0, yearStart = null;
    for (const d of [...sig.keys()].sort((a, b) => a - b)) {
      const pick = sig.get(d).filter((x) => Math.abs(x.diff) >= 0.01 && (v.commodity || x.o.cls !== "commodity") && (v.crypto !== false || x.o.cls !== "crypto")).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 5);
      let pl = 0;
      for (const x of pick) {
        const c = bySym.get(x.o.symbol), b = c[x.i + 1], dir = Math.sign(x.diff), range = R.typicalRange(c, x.i);
        const t = R.dayTrade(b, dir, v.stop ? v.stop * range : 0, COST[x.o.cls]);
        const size = eq * 0.2 * (v.size ? R.sizeFactor(range, x.o.vix[x.i + 1]) : 1);
        pl += size * t.ret; n++; (v.by ??= {})[x.o.cls] = [(v.by?.[x.o.cls]?.[0] ?? 0) + 1, (v.by?.[x.o.cls]?.[1] ?? 0) + t.ret]; net += t.ret; if (t.ret > 0) wins++; if (t.stopped) stops++;
      }
      worst = Math.min(worst, pl / eq); eq += pl; peak = Math.max(peak, eq); dd = Math.min(dd, eq / peak - 1);
    }
    out.push({ variant: name, trades: n, hit: (wins / n * 100).toFixed(1) + "%", netPerTrade: (net / n * 100).toFixed(3) + "%", end: Math.round(eq), maxDrop: (dd * 100).toFixed(1) + "%", worstDay: (worst * 100).toFixed(2) + "%", stopped: stops });
  }
  console.table(out); for (const [k, v] of Object.entries(variants)) console.log(k, JSON.stringify(Object.fromEntries(Object.entries(v.by || {}).map(([c, [n, r]]) => [c, n + " trades, " + (r / n * 100).toFixed(3) + "%"]))));
  fs.writeFileSync(path.join(root, "data", "day1-result.json"), JSON.stringify(out, null, 1));
})();
