// Бърз речников анализ на настроението в заглавия (резервен вариант, когато няма AI ключ).
const POS = [
  "beat", "beats", "surge", "surges", "soar", "soars", "rally", "rallies", "record", "upgrade", "upgraded", "bullish",
  "gain", "gains", "jump", "jumps", "rise", "rises", "strong", "growth", "profit", "outperform", "buy", "approval",
  "approved", "breakthrough", "partnership", "expands", "boost", "boosts", "optimism", "rebound", "climbs", "tops",
  "raises", "higher", "wins", "deal", "inflows", "all-time high",
];
const NEG = [
  "miss", "misses", "plunge", "plunges", "crash", "crashes", "fall", "falls", "drop", "drops", "slump", "downgrade",
  "downgraded", "bearish", "loss", "losses", "lawsuit", "probe", "investigation", "recall", "weak", "cut", "cuts",
  "sell-off", "selloff", "fears", "fear", "warning", "warns", "decline", "declines", "tumble", "tumbles", "slides",
  "lower", "ban", "hack", "hacked", "fraud", "default", "recession", "outflows", "layoffs", "tariff", "tariffs",
  "sanctions", "war",
];

export function headlineSentiment(text: string): number {
  const t = ` ${text.toLowerCase()} `;
  let s = 0;
  for (const w of POS) if (t.includes(` ${w} `) || t.includes(` ${w},`) || t.includes(` ${w}:`)) s += 1;
  for (const w of NEG) if (t.includes(` ${w} `) || t.includes(` ${w},`) || t.includes(` ${w}:`)) s -= 1;
  return Math.max(-1, Math.min(1, s / 2));
}

export function aggregateSentiment(titles: string[]): number | null {
  if (!titles.length) return null;
  const vals = titles.map(headlineSentiment);
  const nonZero = vals.filter((v) => v !== 0);
  if (nonZero.length < 2) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
