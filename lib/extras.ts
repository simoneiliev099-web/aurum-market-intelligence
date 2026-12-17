import { cached, getJson, getText } from "./market";
import { AssetClass } from "./universe";

/** Допълнителни безплатни данни. Ако някой източник не отговори, полето е null и сайтът продължава. */
const US = /^[A-Z]{1,5}(-[A-Z])?$/;
const num = (v: unknown) => {
  const n = parseFloat(String(v ?? "").replace(/[$,%]/g, ""));
  return Number.isFinite(n) ? n : null;
};

export async function earningsDate(symbol: string): Promise<string | null> {
  if (!US.test(symbol)) return null;
  return cached(`earn:${symbol}`, 12 * 3600_000, async () => {
    const d = await getJson(`https://api.nasdaq.com/api/analyst/${encodeURIComponent(symbol.replace("-", "."))}/earnings-date`);
    const m = String(d?.data?.reportText || d?.data?.announcement || "").match(/(\d{2})\/(\d{2})\/(\d{4})/);
    const iso = m ? `${m[3]}-${m[1]}-${m[2]}` : null;
    return iso && Date.parse(iso) > Date.now() - 864e5 ? iso : null;
  });
}

async function valuation(symbol: string) {
  if (!US.test(symbol)) return null;
  return cached(`val:${symbol}`, 12 * 3600_000, async () => {
    const d = await getJson(`https://api.nasdaq.com/api/analyst/${encodeURIComponent(symbol.replace("-", "."))}/peg-ratio`);
    const c = (d?.data?.per?.peRatioChart || []) as { x: string; y: number }[], good = (v?: number) => (v && v > 0 ? v : null);
    return { pe: good(c.find((p) => /actual/i.test(p.x))?.y), forwardPe: good(c.filter((p) => /estimate/i.test(p.x))[1]?.y) };
  });
}

const AREA: Record<string, string> = {
  USD: "US", EUR: "XM", GBP: "GB", JPY: "JP", CHF: "CH", AUD: "AU", CAD: "CA", NZD: "NZ", SEK: "SE", NOK: "NO", PLN: "PL", TRY: "TR", MXN: "MX",
  ZAR: "ZA", CZK: "CZ", HUF: "HU", CNY: "CN", INR: "IN", BRL: "BR", KRW: "KR", ILS: "IL", DKK: "DK", RON: "RO", HKD: "HK", THB: "TH",
};

function csvLine(l: string) {
  const out: string[] = [];
  let cur = "", q = false;
  for (const ch of l) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch;
  }
  return [...out, cur];
}

/** Лихви на централните банки от BIS (Банка за международни разплащания). */
async function policyRates(): Promise<Record<string, { rate: number; date: string }>> {
  return cached("rates", 12 * 3600_000, async () => {
    const url = `https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.${Object.values(AREA).join("+")}?lastNObservations=1&format=csv`;
    const lines = (await getText(url, 15000)).split(/\r?\n/);
    const head = csvLine(lines[0]), a = head.indexOf("REF_AREA"), t = head.indexOf("TIME_PERIOD"), v = head.indexOf("OBS_VALUE");
    const out: Record<string, { rate: number; date: string }> = {};
    for (const l of lines.slice(1)) {
      const c = csvLine(l), cur = Object.keys(AREA).find((k) => AREA[k] === c[a]), rate = num(c[v]);
      if (cur && rate !== null) out[cur] = { rate, date: c[t] };
    }
    if (!Object.keys(out).length) throw new Error("Няма лихви");
    return out;
  });
}

const WORDS: [RegExp, string][] = [
  [/non-farm employment/i, "Нови работни места"], [/unemployment rate/i, "Безработица"], [/unemployment claims/i, "Молби за помощи за безработица"],
  [/\bCPI\b/i, "Инфлация (CPI)"], [/\bPCE\b/i, "Инфлация (PCE)"], [/\bPPI\b/i, "Цени на производител"], [/\bGDP\b/i, "Икономически растеж (БВП)"],
  [/retail sales/i, "Продажби на дребно"], [/(funds|bank|policy|refinancing|cash|overnight) rate/i, "Решение за лихвата"],
  [/press conference/i, "Пресконференция на централната банка"], [/speaks/i, "Реч на централен банкер"], [/\bPMI\b/i, "Бизнес активност (PMI)"],
  [/statement|minutes/i, "Съобщение на централната банка"],
];
export interface CalEvent { title: string; currency: string; at: number }

async function calendar(): Promise<CalEvent[]> {
  return cached("calendar", 4 * 3600_000, async () => {
    const d = (await getJson("https://nfs.faireconomy.media/ff_calendar_thisweek.json")) as { title: string; country: string; date: string; impact: string }[];
    return d.filter((e) => e.impact === "High").map((e) => ({ title: WORDS.find(([r]) => r.test(e.title))?.[1] ?? String(e.title).slice(0, 80), currency: e.country, at: Date.parse(e.date) }));
  });
}

async function upcoming(currencies: string[], hours = 72): Promise<CalEvent[]> {
  const now = Date.now(), seen = new Set<string>();
  return (await calendar()).filter((e) => {
    const k = e.title + e.currency + e.at;
    if (!currencies.includes(e.currency) || e.at < now || e.at > now + hours * 3600_000 || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const PERP: Record<string, string> = { PEPE: "1000PEPE", SHIB: "1000SHIB", BONK: "1000BONK", FLOKI: "1000FLOKI" };

async function futures(symbol: string) {
  const base = symbol.replace(/-USD$/, "").replace(/\d{4,}$/, ""), s = `${PERP[base] || base}USDT`;
  return cached(`perp:${s}`, 30 * 60_000, async () => {
    const none = () => [];
    const [f, oi, tk] = await Promise.all([
      getJson(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${s}&limit=21`),
      getJson(`https://fapi.binance.com/futures/data/openInterestHist?symbol=${s}&period=1d&limit=8`).catch(none),
      getJson(`https://fapi.binance.com/futures/data/takerlongshortRatio?symbol=${s}&period=1d&limit=7`).catch(none),
    ]);
    if (!f.length) throw new Error("Няма фючърси");
    const avg = f.reduce((a: number, x: any) => a + Number(x.fundingRate), 0) / f.length;
    const hours = f.length > 1 ? (f[f.length - 1].fundingTime - f[0].fundingTime) / (f.length - 1) / 3600_000 : 8;
    return {
      fundingYear: avg * (24 / Math.max(1, Math.round(hours))) * 365,
      openInterest7d: oi.length > 1 ? Number(oi[oi.length - 1].sumOpenInterest) / Number(oi[0].sumOpenInterest) - 1 : null,
      buyShare: tk.length ? tk.reduce((a: number, x: any) => a + Number(x.buyVol) / (Number(x.buyVol) + Number(x.sellVol)), 0) / tk.length : null,
    };
  });
}

export async function assetExtras(symbol: string, cls: AssetClass) {
  const nul = () => null, pair = cls === "forex" ? [symbol.slice(0, 3), symbol.slice(3, 6)] : null;
  const [earnings, value, rates, events, perp] = await Promise.all([
    cls === "stock" ? earningsDate(symbol).catch(nul) : null,
    cls === "stock" ? valuation(symbol).catch(nul) : null,
    pair ? policyRates().catch(nul) : null,
    upcoming(pair || ["USD"]).catch(nul),
    cls === "crypto" ? futures(symbol).catch(nul) : null,
  ]);
  const a = pair && rates?.[pair[0]], b = pair && rates?.[pair[1]];
  return {
    earnings, value,
    carry: pair && a && b ? { base: pair[0], quote: pair[1], baseRate: a.rate, quoteRate: b.rate, diff: a.rate - b.rate, date: a.date < b.date ? a.date : b.date } : null,
    events: events?.slice(0, 6) ?? null,
    futures: perp,
  };
}
export type Extras = Awaited<ReturnType<typeof assetExtras>>;
