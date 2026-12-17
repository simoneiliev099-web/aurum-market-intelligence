import { type Tr, translator } from "./i18n";
import { AssetClass, tradingDaysPerYear } from "./universe";

export interface Candle {
  t: number; // unix seconds
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export function sma(values: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

export function ema(values: number[], n: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  const k = 2 / (n + 1);
  let prev: number | null = null;
  for (let i = 0; i < values.length; i++) {
    if (i < n - 1) continue;
    if (prev === null) {
      prev = values.slice(0, n).reduce((a, b) => a + b, 0) / n;
    } else {
      prev = values[i] * k + prev * (1 - k);
    }
    out[i] = prev;
  }
  return out;
}

export function rsi(values: number[], n = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const g = Math.max(d, 0);
    const l = Math.max(-d, 0);
    if (i <= n) {
      gain += g;
      loss += l;
      if (i === n) {
        gain /= n;
        loss /= n;
        out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
      }
    } else {
      gain = (gain * (n - 1) + g) / n;
      loss = (loss * (n - 1) + l) / n;
      out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
    }
  }
  return out;
}

export function macd(values: number[]) {
  const e12 = ema(values, 12);
  const e26 = ema(values, 26);
  const line = values.map((_, i) => (e12[i] !== null && e26[i] !== null ? (e12[i] as number) - (e26[i] as number) : null));
  const firstIdx = line.findIndex((x) => x !== null);
  const signal: (number | null)[] = new Array(values.length).fill(null);
  if (firstIdx >= 0) {
    const compact = line.slice(firstIdx) as number[];
    const sig = ema(compact, 9);
    sig.forEach((v, j) => (signal[firstIdx + j] = v));
  }
  const hist = line.map((v, i) => (v !== null && signal[i] !== null ? v - (signal[i] as number) : null));
  return { line, signal, hist };
}

export function bollinger(values: number[], n = 20, k = 2) {
  const mid = sma(values, n);
  const upper: (number | null)[] = [];
  const lower: (number | null)[] = [];
  for (let i = 0; i < values.length; i++) {
    if (mid[i] === null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    const slice = values.slice(i - n + 1, i + 1);
    const m = mid[i] as number;
    const sd = Math.sqrt(slice.reduce((a, b) => a + (b - m) ** 2, 0) / n);
    upper.push(m + k * sd);
    lower.push(m - k * sd);
  }
  return { mid, upper, lower };
}

export function atr(candles: Candle[], n = 14): (number | null)[] {
  const tr = candles.map((c, i) =>
    i === 0 ? c.h - c.l : Math.max(c.h - c.l, Math.abs(c.h - candles[i - 1].c), Math.abs(c.l - candles[i - 1].c)),
  );
  return sma(tr, n);
}

export function logReturns(closes: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) r.push(Math.log(closes[i] / closes[i - 1]));
  }
  return r;
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const std = (a: number[]) => {
  const m = mean(a);
  return a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)) : 0;
};

function maxDrawdown(closes: number[]) {
  let peak = closes[0];
  let mdd = 0;
  for (const c of closes) {
    peak = Math.max(peak, c);
    mdd = Math.min(mdd, c / peak - 1);
  }
  return mdd;
}

function pctChange(closes: number[], lookback: number) {
  if (closes.length <= lookback) return null;
  const a = closes[closes.length - 1 - lookback];
  return a > 0 ? closes[closes.length - 1] / a - 1 : null;
}

export interface ScoreComponent {
  key: string;
  label: string;
  value: number; // -1..1
  weight: number;
  note: string;
}

export interface Metrics {
  price: number;
  change1d: number | null;
  change1w: number | null;
  change1m: number | null;
  change3m: number | null;
  change6m: number | null;
  change1y: number | null;
  rsi14: number | null;
  sma50: number | null;
  sma200: number | null;
  macdHist: number | null;
  atrPct: number | null;
  volAnnual: number;
  sharpe1y: number | null;
  maxDrawdown1y: number;
  high52: number;
  low52: number;
  support: number;
  resistance: number;
}

export interface Signal {
  score: number; // -100..100
  label: string;
  tone: "strong-buy" | "buy" | "neutral" | "sell" | "strong-sell";
  components: ScoreComponent[];
}

export interface Backtest {
  samples: number;
  signalDays: number;
  hitRate: number | null; // % от бичите сигнали, последвани от ръст след horizon дни
  baseRate: number; // % от всички дни, последвани от ръст
  avgFwdSignal: number | null;
  avgFwdAll: number;
  edge: number | null; // hitRate - baseRate
  horizon: number;
  verdict: string;
}

const clamp = (x: number, a = -1, b = 1) => Math.max(a, Math.min(b, x));

function pushConsensus(comps: ScoreComponent[], cons: (number | null)[] | null, i: number, weight: number) {
  const v = cons?.[i];
  if (v == null) return;
  comps.push({
    key: "consensus",
    label: "Индикатори",
    value: clamp(v * 1.5),
    weight,
    note: tr`Консенсус на 20+ индикатора: ${v > 0.15 ? tr("купуване") : v < -0.15 ? tr("продаване") : tr("неутрално")}`,
  });
}

/** Изчислява композитния резултат в точка i от вече изчислени серии. Ползва се и за backtest. */
function scoreAt(
  i: number,
  closes: number[],
  s50: (number | null)[],
  s200: (number | null)[],
  r: (number | null)[],
  mh: (number | null)[],
  vol: number,
  sentiment: number | null,
  cons: (number | null)[] | null = null,
): ScoreComponent[] {
  const c = closes[i];
  const comps: ScoreComponent[] = [];
  pushConsensus(comps, cons, i, 0.2);

  // 1) Тренд
  let trend = 0;
  let trendNote = "Недостатъчно история";
  if (s50[i] !== null) {
    const a = s50[i] as number;
    const above50 = c > a ? 1 : -1;
    const slope = i >= 20 && s50[i - 20] !== null ? (a / (s50[i - 20] as number) - 1) * 10 : 0;
    let above200 = 0;
    let golden = 0;
    if (s200[i] !== null) {
      above200 = c > (s200[i] as number) ? 1 : -1;
      golden = a > (s200[i] as number) ? 1 : -1;
    }
    trend = clamp(0.3 * above50 + 0.3 * above200 + 0.2 * golden + 0.2 * clamp(slope));
    trendNote =
      (above50 > 0 ? tr("Над") : tr("Под")) +
      tr(" 50-дневната средна") +
      (s200[i] !== null ? tr`, ${above200 > 0 ? tr("над") : tr("под")} 200-дневната` : "") +
      (golden > 0 ? tr(" (златен кръст)") : golden < 0 ? tr(" (кръст на смъртта)") : "");
  }
  comps.push({ key: "trend", label: "Тренд", value: trend, weight: 0.3, note: trendNote });

  // 2) Моментум (риск-коригиран)
  const lb = (n: number) => (i - n >= 0 ? c / closes[i - n] - 1 : 0);
  const volQ = Math.max(vol, 0.05);
  const mom = clamp(((0.5 * lb(63) + 0.5 * lb(126)) / (volQ * 0.6)) * 1.0);
  comps.push({
    key: "momentum",
    label: "Моментум",
    value: mom,
    weight: 0.25,
    note: tr`3м: ${(lb(63) * 100).toFixed(1)}%, 6м: ${(lb(126) * 100).toFixed(1)}%`,
  });

  // 3) RSI (прекупеност/препроданост)
  let rsiV = 0;
  let rsiNote = "—";
  if (r[i] !== null) {
    const x = r[i] as number;
    if (x > 75) rsiV = -0.8;
    else if (x > 70) rsiV = -0.4;
    else if (x < 25) rsiV = 0.8;
    else if (x < 30) rsiV = 0.4;
    else rsiV = (x - 50) / 100; // лек моментум
    rsiNote = `RSI ${x.toFixed(0)}${x > 70 ? tr(" · прекупен") : x < 30 ? tr(" · препродаден") : ""}`;
  }
  comps.push({ key: "rsi", label: "RSI", value: rsiV, weight: 0.15, note: rsiNote });

  // 4) MACD
  let mV = 0;
  let mNote = "—";
  if (mh[i] !== null) {
    const h = mh[i] as number;
    const prev = mh[i - 1] ?? h;
    mV = clamp((h > 0 ? 0.5 : -0.5) + (h > (prev as number) ? 0.3 : -0.3));
    mNote = tr`Хистограма ${h > 0 ? tr("положителна") : tr("отрицателна")}, ${h > (prev as number) ? tr("расте") : tr("намалява")}`;
  }
  comps.push({ key: "macd", label: "MACD", value: mV, weight: 0.15, note: mNote });

  // 5) Риск (волатилност)
  const riskV = clamp(1 - vol / 0.6, -1, 0.6);
  comps.push({
    key: "risk",
    label: "Риск",
    value: riskV,
    weight: 0.15,
    note: tr`Годишна волатилност ${(vol * 100).toFixed(0)}%`,
  });

  if (sentiment !== null) {
    comps.push({
      key: "news",
      label: "Новини",
      value: clamp(sentiment),
      weight: 0.15,
      note: sentiment > 0.15 ? "Предимно позитивни" : sentiment < -0.15 ? "Предимно негативни" : "Смесени",
    });
  }
  return comps;
}

function toSignal(comps: ScoreComponent[]): Signal {
  const wsum = comps.reduce((a, c) => a + c.weight, 0);
  const score = Math.round((comps.reduce((a, c) => a + c.value * c.weight, 0) / wsum) * 100);
  let tone: Signal["tone"] = "neutral";
  let label = "Неутрално";
  if (score >= 45) [tone, label] = ["strong-buy", "Силно купуване"];
  else if (score >= 15) [tone, label] = ["buy", "Купуване"];
  else if (score <= -45) [tone, label] = ["strong-sell", "Силно продаване"];
  else if (score <= -15) [tone, label] = ["sell", "Продаване"];
  return { score, label, tone, components: comps };
}

export interface Analysis {
  metrics: Metrics;
  signal: Signal;
  backtest: Backtest;
  series: {
    sma50: (number | null)[];
    sma200: (number | null)[];
    bbUpper: (number | null)[];
    bbLower: (number | null)[];
    rsi: (number | null)[];
  };
  returns: number[];
}

// analyze and analyzeShort run start to finish without waiting, so one shared translator is safe here
let tr: Tr = translator("bg");

export function analyze(candles: Candle[], cls: AssetClass, sentiment: number | null = null, cons: (number | null)[] | null = null, t: Tr = translator("bg")): Analysis {
  tr = t;
  const closes = candles.map((c) => c.c);
  const n = closes.length;
  const tdy = tradingDaysPerYear(cls);
  const rets = logReturns(closes);
  const recent = rets.slice(-Math.min(rets.length, tdy));
  const vol = std(recent) * Math.sqrt(tdy);

  const s50 = sma(closes, 50);
  const s200 = sma(closes, 200);
  const r = rsi(closes, 14);
  const m = macd(closes);
  const bb = bollinger(closes, 20, 2);
  const a = atr(candles, 14);

  const comps = scoreAt(n - 1, closes, s50, s200, r, m.hist, vol, sentiment, cons);
  const signal = toSignal(comps);

  // Backtest на композитния сигнал (без новини, защото няма исторически новини)
  const horizon = 20;
  let all = 0;
  let up = 0;
  let sumAll = 0;
  let sig = 0;
  let sigUp = 0;
  let sumSig = 0;
  for (let i = 200; i < n - horizon; i += 1) {
    const fwd = closes[i + horizon] / closes[i] - 1;
    all++;
    sumAll += fwd;
    if (fwd > 0) up++;
    const sc = toSignal(scoreAt(i, closes, s50, s200, r, m.hist, vol, null, cons)).score;
    if (sc >= 15) {
      sig++;
      sumSig += fwd;
      if (fwd > 0) sigUp++;
    }
  }
  const baseRate = all ? up / all : 0;
  const hitRate = sig ? sigUp / sig : null;
  const edge = hitRate !== null ? hitRate - baseRate : null;
  let verdict = "Недостатъчно данни за проверка на сигнала.";
  if (sig >= 15 && edge !== null) {
    if (edge > 0.05) verdict = "Исторически сигналът е давал реално предимство за този актив.";
    else if (edge > 0) verdict = "Лек плюс спрямо случайност. Ползвай го като допълнение, не като основа.";
    else verdict = "Исторически сигналът НЕ е бил по-добър от случайност тук. Не разчитай само на него.";
  }

  const last252 = closes.slice(-Math.min(n, tdy));
  const meanR = mean(recent) * tdy;
  const lows = candles.slice(-60).map((c) => c.l);
  const highs = candles.slice(-60).map((c) => c.h);

  const metrics: Metrics = {
    price: closes[n - 1],
    change1d: pctChange(closes, 1),
    change1w: pctChange(closes, cls === "crypto" ? 7 : 5),
    change1m: pctChange(closes, cls === "crypto" ? 30 : 21),
    change3m: pctChange(closes, cls === "crypto" ? 91 : 63),
    change6m: pctChange(closes, cls === "crypto" ? 182 : 126),
    change1y: pctChange(closes, tdy),
    rsi14: r[n - 1],
    sma50: s50[n - 1],
    sma200: s200[n - 1],
    macdHist: m.hist[n - 1],
    atrPct: a[n - 1] !== null ? (a[n - 1] as number) / closes[n - 1] : null,
    volAnnual: vol,
    sharpe1y: vol > 0 ? (meanR - 0.04) / vol : null,
    maxDrawdown1y: maxDrawdown(last252),
    high52: Math.max(...candles.slice(-tdy).map((c) => c.h)),
    low52: Math.min(...candles.slice(-tdy).map((c) => c.l)),
    support: Math.min(...lows),
    resistance: Math.max(...highs),
  };

  return {
    metrics,
    signal,
    backtest: {
      samples: all,
      signalDays: sig,
      hitRate,
      baseRate,
      avgFwdSignal: sig ? sumSig / sig : null,
      avgFwdAll: all ? sumAll / all : 0,
      edge,
      horizon,
      verdict,
    },
    series: { sma50: s50, sma200: s200, bbUpper: bb.upper, bbLower: bb.lower, rsi: r },
    returns: rets,
  };
}

// =====================================================================
// КРАТКОСРОЧЕН РЕЖИМ (дни до 2 седмици)
// =====================================================================

export interface TradePlan {
  direction: "long" | "short" | "wait";
  entry: number;
  stop: number;
  target: number;
  riskPct: number; // разстояние до стопа в %
  rewardPct: number;
  rr: number;
  probTarget: number | null; // шанс целта да се удари преди стопа (≤ 10 дни)
  probStop: number | null;
  holdDays: number;
}

export interface ShortAnalysis {
  signal: Signal;
  backtest: Backtest & { shortHitRate: number | null; shortSignals: number; combinedAccuracy: number | null };
  plan: TradePlan;
  ema9: (number | null)[];
  ema21: (number | null)[];
}

function shortScoreAt(
  i: number,
  candles: Candle[],
  closes: number[],
  e9: (number | null)[],
  e21: (number | null)[],
  r: (number | null)[],
  mh: (number | null)[],
  bbU: (number | null)[],
  bbL: (number | null)[],
  dailyVol: number,
  volAvg: (number | null)[],
  sentiment: number | null,
  cons: (number | null)[] | null = null,
): ScoreComponent[] {
  const c = closes[i];
  const comps: ScoreComponent[] = [];
  pushConsensus(comps, cons, i, 0.25);

  // 1) Краткосрочен тренд: EMA9 спрямо EMA21 + цена спрямо EMA21
  let t = 0;
  let tNote = "—";
  if (e9[i] != null && e21[i] != null) {
    const a = e9[i] as number;
    const b = e21[i] as number;
    const cross = a > b ? 1 : -1;
    const above = c > b ? 1 : -1;
    const slope = i >= 3 && e9[i - 3] != null ? clamp(((a / (e9[i - 3] as number) - 1) / Math.max(dailyVol, 0.003)) * 0.5) : 0;
    t = clamp(0.4 * cross + 0.3 * above + 0.3 * slope);
    tNote = tr`EMA9 ${a > b ? tr("над") : tr("под")} EMA21, цена ${c > b ? tr("над") : tr("под")} EMA21`;
  }
  comps.push({ key: "strend", label: "Тренд (дни)", value: t, weight: 0.3, note: tNote });

  // 2) Моментум 5 и 10 дни, спрямо дневната волатилност
  const lb = (n: number) => (i - n >= 0 ? Math.log(c / closes[i - n]) : 0);
  const z5 = lb(5) / (Math.max(dailyVol, 0.002) * Math.sqrt(5));
  const z10 = lb(10) / (Math.max(dailyVol, 0.002) * Math.sqrt(10));
  const mom = clamp((0.5 * z5 + 0.5 * z10) / 1.5);
  comps.push({ key: "smom", label: "Моментум", value: mom, weight: 0.25, note: tr`5д: ${((Math.exp(lb(5)) - 1) * 100).toFixed(1)}%, 10д: ${((Math.exp(lb(10)) - 1) * 100).toFixed(1)}%` });

  // 3) RSI като прекупеност / препроданост
  let rv = 0;
  let rNote = "—";
  if (r[i] != null) {
    const x = r[i] as number;
    rv = x > 78 ? -0.9 : x > 70 ? -0.5 : x < 22 ? 0.9 : x < 30 ? 0.5 : (x - 50) / 80;
    rNote = `RSI ${x.toFixed(0)}${x > 70 ? tr(" · прекупен (риск от връщане)") : x < 30 ? tr(" · препродаден (шанс за отскок)") : ""}`;
  }
  comps.push({ key: "srsi", label: "RSI", value: rv, weight: 0.15, note: rNote });

  // 4) Bollinger: позиция в канала
  let bv = 0;
  let bNote = "—";
  if (bbU[i] != null && bbL[i] != null) {
    const u = bbU[i] as number;
    const l = bbL[i] as number;
    const pb = (c - l) / Math.max(u - l, 1e-9);
    bv = pb > 1 ? -0.6 : pb > 0.9 ? -0.3 : pb < 0 ? 0.6 : pb < 0.1 ? 0.3 : 0;
    bNote = tr`Позиция в канала ${(pb * 100).toFixed(0)}%`;
  }
  comps.push({ key: "sbb", label: "Bollinger", value: bv, weight: 0.1, note: bNote });

  // 5) MACD ускорение
  let mv = 0;
  let mNote = "—";
  if (mh[i] != null && mh[i - 1] != null) {
    const h = mh[i] as number;
    const p = mh[i - 1] as number;
    mv = clamp((h > p ? 0.6 : -0.6) + (h > 0 ? 0.3 : -0.3));
    mNote = h > p ? "Ускорява нагоре" : tr("Ускорява надолу");
  }
  comps.push({ key: "smacd", label: "MACD", value: mv, weight: 0.12, note: mNote });

  // 6) Обем: силен обем потвърждава посоката на деня
  if (volAvg[i] != null && (volAvg[i] as number) > 0 && candles[i].v > 0) {
    const ratio = candles[i].v / (volAvg[i] as number);
    const dir = i > 0 ? Math.sign(c - closes[i - 1]) : 0;
    const vv = clamp(dir * Math.min(Math.max(ratio - 1, 0), 2) * 0.5);
    comps.push({ key: "svol", label: "Обем", value: vv, weight: 0.08, note: tr`${ratio.toFixed(1)}× спрямо средния` });
  }

  if (sentiment !== null) {
    comps.push({ key: "news", label: "Новини", value: clamp(sentiment), weight: 0.15, note: sentiment > 0.15 ? "Предимно позитивни" : sentiment < -0.15 ? "Предимно негативни" : "Смесени" });
  }
  return comps;
}

/** Шанс целта да бъде ударена преди стопа в рамките на holdDays (bootstrap от дневните движения, без тренд). */
export function barrierProbability(returns: number[], up: number, down: number, holdDays: number, paths = 4000) {
  const hist = returns.slice(-500);
  const n = hist.length;
  if (n < 30) return { target: null, stop: null };
  const m = hist.reduce((a, b) => a + b, 0) / n;
  let seed = 12345;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let hitT = 0;
  let hitS = 0;
  const lu = Math.log(1 + up);
  const ld = Math.log(1 - down);
  for (let p = 0; p < paths; p++) {
    let x = 0;
    for (let d = 0; d < holdDays; d++) {
      x += hist[Math.floor(rand() * n)] - m;
      if (x >= lu) { hitT++; break; }
      if (x <= ld) { hitS++; break; }
    }
  }
  return { target: hitT / paths, stop: hitS / paths };
}

export function analyzeShort(candles: Candle[], cls: AssetClass, sentiment: number | null = null, cons: (number | null)[] | null = null, t: Tr = translator("bg")): ShortAnalysis {
  tr = t;
  const closes = candles.map((c) => c.c);
  const n = closes.length;
  const rets = logReturns(closes);
  const dailyVol = std(rets.slice(-60));
  const e9 = ema(closes, 9);
  const e21 = ema(closes, 21);
  const r = rsi(closes, 14);
  const m = macd(closes);
  const bb = bollinger(closes, 20, 2);
  const a = atr(candles, 14);
  const volAvg = sma(candles.map((c) => c.v), 20);

  const signal = toSignal(shortScoreAt(n - 1, candles, closes, e9, e21, r, m.hist, bb.upper, bb.lower, dailyVol, volAvg, sentiment, cons));

  // Backtest: 5 дни напред, и за дълги, и за къси сигнали
  const horizon = 5;
  let all = 0, up = 0, sumAll = 0, sig = 0, sigUp = 0, sumSig = 0, sh = 0, shDown = 0;
  for (let i = 60; i < n - horizon; i++) {
    const fwd = closes[i + horizon] / closes[i] - 1;
    all++;
    sumAll += fwd;
    if (fwd > 0) up++;
    const sc = toSignal(shortScoreAt(i, candles, closes, e9, e21, r, m.hist, bb.upper, bb.lower, dailyVol, volAvg, null, cons)).score;
    if (sc >= 15) { sig++; sumSig += fwd; if (fwd > 0) sigUp++; }
    else if (sc <= -15) { sh++; if (fwd < 0) shDown++; }
  }
  const baseRate = all ? up / all : 0;
  const hitRate = sig ? sigUp / sig : null;
  const shortHitRate = sh ? shDown / sh : null;
  const edge = hitRate !== null ? hitRate - baseRate : null;
  const combinedAccuracy = sig + sh > 0 ? (sigUp + shDown) / (sig + sh) : null;
  let verdict = "Недостатъчно данни.";
  if (sig + sh >= 20 && combinedAccuracy !== null) {
    if (combinedAccuracy > 0.56) verdict = "Краткосрочният сигнал исторически е познавал посоката по-често от случайността при този актив.";
    else if (combinedAccuracy > 0.51) verdict = tr("Леко над случайността. Ползвай стопа задължително.");
    else verdict = "Исторически краткосрочният сигнал тук е бил на ниво хвърляне на монета. Не търгувай само по него.";
  }

  // План за сделка
  const price = closes[n - 1];
  const atrV = (a[n - 1] as number) || price * dailyVol;
  const dir: TradePlan["direction"] = signal.score >= 15 ? "long" : signal.score <= -15 ? "short" : "wait";
  const stopDist = 1.5 * atrV;
  const tgtDist = 2.5 * atrV;
  const holdDays = cls === "crypto" ? 10 : 10;
  const pr =
    dir === "short"
      ? barrierProbability(rets, stopDist / price, tgtDist / price, holdDays)
      : barrierProbability(rets, tgtDist / price, stopDist / price, holdDays);
  const plan: TradePlan = {
    direction: dir,
    entry: price,
    stop: dir === "short" ? price + stopDist : price - stopDist,
    target: dir === "short" ? price - tgtDist : price + tgtDist,
    riskPct: stopDist / price,
    rewardPct: tgtDist / price,
    rr: tgtDist / stopDist,
    probTarget: dir === "short" ? pr.stop : pr.target,
    probStop: dir === "short" ? pr.target : pr.stop,
    holdDays,
  };

  return {
    signal,
    backtest: {
      samples: all, signalDays: sig, hitRate, baseRate, avgFwdSignal: sig ? sumSig / sig : null, avgFwdAll: all ? sumAll / all : 0,
      edge, horizon, verdict, shortHitRate, shortSignals: sh, combinedAccuracy,
    },
    plan,
    ema9: e9,
    ema21: e21,
  };
}
