import "server-only";
import { en } from "./i18n/en";
import { Candle } from "./indicators";
import { AssetClass, guessClass, UNIVERSE } from "./universe";
import { headlineSentiment } from "./sentiment";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

// ---------- прост кеш в паметта ----------
const cache = new Map<string, { exp: number; val: unknown }>();
export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.val as T;
  const val = await fn();
  cache.set(key, { exp: Date.now() + ttlMs, val });
  return val;
}

export async function getJson(url: string, timeoutMs = 9000): Promise<any> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

export async function getText(url: string, timeoutMs = 9000): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

// ---------- исторически цени ----------
export interface History {
  symbol: string;
  name: string;
  cls: AssetClass;
  currency: string;
  exchange: string;
  candles: Candle[];
  demo: boolean;
}

export async function getHistory(symbol: string, range = "5y"): Promise<History> {
  // Без измислени цени: ако Yahoo не върне данни, грешката се показва честно.
  return cached(`hist:${symbol}:${range}`, 5 * 60_000, () => fetchYahooHistory(symbol, range));
}

/** Часови свещи (последните ~60 дни) за краткосрочната графика. */
export async function getIntraday(symbol: string): Promise<Candle[] | null> {
  return cached(`intra:${symbol}`, 5 * 60_000, async () => {
    try {
      const h = await fetchYahooHistory(symbol, "60d", "60m");
      return h.candles;
    } catch {
      return null;
    }
  });
}

export async function fetchYahooHistory(symbol: string, range: string, interval = "1d"): Promise<History> {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false&events=div,splits`;
  let data: any;
  try {
    data = await getJson(`https://query1.finance.yahoo.com${path}`);
  } catch {
    data = await getJson(`https://query2.finance.yahoo.com${path}`);
  }
  const r = data?.chart?.result?.[0];
  if (!r?.timestamp) throw new Error("Няма данни");
  const q = r.indicators.quote[0];
  const adj: number[] | undefined = r.indicators.adjclose?.[0]?.adjclose;
  const candles: Candle[] = [];
  for (let i = 0; i < r.timestamp.length; i++) {
    const c = q.close[i];
    if (c == null || q.open[i] == null || c <= 0 || q.open[i] <= 0) continue; // петролът беше под нулата през април 2020 г.
    // коригираме OHLC за сплитове/дивиденти, ако има adjclose
    const f = adj && adj[i] ? adj[i] / c : 1;
    candles.push({
      t: r.timestamp[i],
      o: q.open[i] * f,
      h: (q.high[i] ?? c) * f,
      l: (q.low[i] ?? c) * f,
      c: c * f,
      v: q.volume?.[i] ?? 0,
    });
  }
  // При Forex Yahoo дава за „затваряне“ цената от НАЧАЛОТО на деня, а връх и дъно от целия ден.
  // Така индикаторите „виждат“ бъдещето. Истинското затваряне е отварянето на следващия ден.
  if (interval === "1d" && symbol.endsWith("=X")) {
    for (let i = 0; i < candles.length - 1; i++) {
      const c = candles[i];
      c.c = candles[i + 1].o;
      c.h = Math.max(c.h, c.c);
      c.l = Math.min(c.l, c.c);
    }
  }
  if (candles.length < 30) throw new Error("Твърде малко данни");
  const m = r.meta || {};
  const known = UNIVERSE.find((u) => u.symbol === symbol);
  return {
    symbol,
    name: known?.name || m.longName || m.shortName || symbol,
    cls: guessClass(symbol, m.instrumentType),
    currency: m.currency || "USD",
    exchange: m.fullExchangeName || m.exchangeName || "",
    candles,
    demo: false,
  };
}

// ---------- търсене ----------
export interface SearchHit {
  symbol: string;
  name: string;
  cls: AssetClass;
  exchange: string;
}

export async function searchSymbols(q: string): Promise<SearchHit[]> {
  const local = UNIVERSE.filter(
    (u) => u.symbol.toLowerCase().includes(q.toLowerCase()) || [u.name, en[u.name] || ""].some((n) => n.toLowerCase().includes(q.toLowerCase())),
  ).map((u) => ({ symbol: u.symbol, name: u.name, cls: u.cls, exchange: "" }));
  try {
    const data = await cached(`search:${q}`, 60 * 60_000, () =>
      getJson(
        `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0&enableFuzzyQuery=true`,
      ),
    );
    const remote: SearchHit[] = (data.quotes || [])
      .filter((x: any) => x.symbol && x.quoteType !== "OPTION")
      .map((x: any) => ({
        symbol: x.symbol,
        name: x.longname || x.shortname || x.symbol,
        cls: guessClass(x.symbol, x.quoteType),
        exchange: x.exchDisp || "",
      }));
    const seen = new Set<string>();
    return [...local, ...remote].filter((h) => (seen.has(h.symbol) ? false : (seen.add(h.symbol), true))).slice(0, 12);
  } catch {
    return local.slice(0, 12);
  }
}

// ---------- новини ----------
export interface NewsItem {
  title: string;
  url: string;
  source: string;
  published: number; // ms
  sentiment: number;
}

function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function parseRss(xml: string): NewsItem[] {
  const items: NewsItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = m[1];
    const get = (tag: string) => decode(block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] || "");
    let title = get("title");
    const source = get("source");
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const pub = Date.parse(get("pubDate"));
    items.push({
      title,
      url: get("link"),
      source: source || "Google News",
      published: isNaN(pub) ? Date.now() : pub,
      sentiment: headlineSentiment(title),
    });
  }
  return items;
}

async function googleNews(query: string): Promise<NewsItem[]> {
  const xml = await getText(
    `https://news.google.com/rss/search?q=${encodeURIComponent(query + " when:7d")}&hl=en-US&gl=US&ceid=US:en`,
  );
  return parseRss(xml);
}

async function googleTopic(topic: "BUSINESS" | "WORLD" | "TECHNOLOGY"): Promise<NewsItem[]> {
  const xml = await getText(`https://news.google.com/rss/headlines/section/topic/${topic}?hl=en-US&gl=US&ceid=US:en`);
  return parseRss(xml);
}

async function yahooNews(query: string): Promise<NewsItem[]> {
  const data = await getJson(
    `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=0&newsCount=15`,
  );
  return (data.news || []).map((n: any) => ({
    title: n.title,
    url: n.link,
    source: n.publisher || "Yahoo Finance",
    published: (n.providerPublishTime || 0) * 1000,
    sentiment: headlineSentiment(n.title || ""),
  }));
}

async function gdelt(query: string): Promise<NewsItem[]> {
  const data = await getJson(
    `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query + " sourcelang:english")}&mode=artlist&maxrecords=20&format=json&sort=datedesc&timespan=3d`,
    4000,
  );
  return (data.articles || []).map((a: any) => {
    const s = String(a.seendate || "");
    const iso = s.length >= 15 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:00Z` : "";
    return {
      title: a.title,
      url: a.url,
      source: a.domain || "GDELT",
      published: Date.parse(iso) || Date.now(),
      sentiment: headlineSentiment(a.title || ""),
    };
  });
}

function merge(lists: PromiseSettledResult<NewsItem[]>[], limit: number): NewsItem[] {
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const l of lists) {
    if (l.status !== "fulfilled") continue;
    for (const n of l.value) {
      const key = n.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
      if (!n.title || seen.has(key)) continue;
      seen.add(key);
      out.push(n);
    }
  }
  return out.sort((a, b) => b.published - a.published).slice(0, limit);
}

export async function assetNews(symbol: string, name: string, cls: AssetClass): Promise<NewsItem[]> {
  return cached(`news:${symbol}`, 10 * 60_000, async () => {
    const base = symbol.replace(/-USD$|=X$|=F$/, "");
    const q =
      cls === "stock" ? `${name} stock` : cls === "crypto" ? `${name} crypto` : cls === "forex" ? `${name.replace(" / ", "")} forex` : name;
    const lists = await Promise.allSettled([yahooNews(cls === "stock" ? symbol : base), googleNews(q), gdelt(`"${name}"`)]);
    return merge(lists, 30);
  });
}

export async function worldNews(): Promise<NewsItem[]> {
  return cached("news:world", 10 * 60_000, async () => {
    const lists = await Promise.allSettled([
      googleTopic("BUSINESS"),
      googleTopic("WORLD"),
      googleNews("stock market OR Federal Reserve OR ECB OR inflation"),
      googleNews("bitcoin OR crypto market"),
      googleNews("forex dollar euro yen"),
      gdelt("(economy OR markets OR geopolitics)"),
    ]);
    return merge(lists, 60);
  });
}

// ---------- индекс страх/алчност (крипто) ----------
export async function cryptoFearGreed(): Promise<{ value: number; label: string } | null> {
  try {
    return await cached("fng", 30 * 60_000, async () => {
      const d = await getJson("https://api.alternative.me/fng/?limit=1");
      return { value: Number(d.data[0].value), label: String(d.data[0].value_classification) };
    });
  } catch {
    return null;
  }
}
