import { type Tr, translator } from "./i18n";
import { bollinger, Candle, ema, macd, rsi, sma } from "./indicators";

export type Vote = "buy" | "sell" | "neutral";

export interface IndicatorReading {
  name: string;
  group: "Осцилатори" | "Тренд" | "Средни" | "Обем";
  value: string;
  vote: Vote;
  note: string;
}

export interface Technicals {
  readings: IndicatorReading[];
  summary: { buy: number; sell: number; neutral: number; score: number; label: string };
  pivots: { p: number; r1: number; r2: number; r3: number; s1: number; s2: number; s3: number };
  fib: { level: string; price: number }[];
  /** консенсус -1..1 за всеки ден (за backtest и скора) */
  consensus: (number | null)[];
}

const N = (n: number) => new Array<number | null>(n).fill(null);

function stochastic(c: Candle[], k = 14, d = 3) {
  const raw = N(c.length);
  for (let i = k - 1; i < c.length; i++) {
    let hi = -Infinity, lo = Infinity;
    for (let j = i - k + 1; j <= i; j++) { hi = Math.max(hi, c[j].h); lo = Math.min(lo, c[j].l); }
    raw[i] = hi === lo ? 50 : ((c[i].c - lo) / (hi - lo)) * 100;
  }
  const K = N(c.length);
  for (let i = 0; i < c.length; i++) {
    const s = raw.slice(Math.max(0, i - d + 1), i + 1);
    if (s.length === d && s.every((x) => x != null)) K[i] = (s as number[]).reduce((a, b) => a + b, 0) / d;
  }
  const D = N(c.length);
  for (let i = 0; i < c.length; i++) {
    const s = K.slice(Math.max(0, i - d + 1), i + 1);
    if (s.length === d && s.every((x) => x != null)) D[i] = (s as number[]).reduce((a, b) => a + b, 0) / d;
  }
  return { K, D };
}

function williams(c: Candle[], n = 14) {
  const out = N(c.length);
  for (let i = n - 1; i < c.length; i++) {
    let hi = -Infinity, lo = Infinity;
    for (let j = i - n + 1; j <= i; j++) { hi = Math.max(hi, c[j].h); lo = Math.min(lo, c[j].l); }
    out[i] = hi === lo ? -50 : ((hi - c[i].c) / (hi - lo)) * -100;
  }
  return out;
}

function cci(c: Candle[], n = 20) {
  const tp = c.map((x) => (x.h + x.l + x.c) / 3);
  const m = sma(tp, n);
  const out = N(c.length);
  for (let i = n - 1; i < c.length; i++) {
    const mm = m[i] as number;
    let md = 0;
    for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - mm);
    md /= n;
    out[i] = md === 0 ? 0 : (tp[i] - mm) / (0.015 * md);
  }
  return out;
}

/** Wilder ADX с +DI/-DI */
function adx(c: Candle[], n = 14) {
  const len = c.length;
  const ADX = N(len), PDI = N(len), MDI = N(len);
  let trS = 0, pS = 0, mS = 0, adxV = 0;
  const dx: number[] = [];
  for (let i = 1; i < len; i++) {
    const up = c[i].h - c[i - 1].h;
    const dn = c[i - 1].l - c[i].l;
    const pdm = up > dn && up > 0 ? up : 0;
    const mdm = dn > up && dn > 0 ? dn : 0;
    const tr = Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c));
    if (i <= n) { trS += tr; pS += pdm; mS += mdm; if (i < n) continue; }
    else { trS = trS - trS / n + tr; pS = pS - pS / n + pdm; mS = mS - mS / n + mdm; }
    const p = trS ? (100 * pS) / trS : 0;
    const m = trS ? (100 * mS) / trS : 0;
    PDI[i] = p; MDI[i] = m;
    const d = p + m ? (100 * Math.abs(p - m)) / (p + m) : 0;
    dx.push(d);
    if (dx.length === n) adxV = dx.reduce((a, b) => a + b, 0) / n;
    else if (dx.length > n) adxV = (adxV * (n - 1) + d) / n;
    if (dx.length >= n) ADX[i] = adxV;
  }
  return { ADX, PDI, MDI };
}

function supertrend(c: Candle[], n = 10, mult = 3) {
  const len = c.length;
  const dir = new Array<number>(len).fill(1);
  const line = N(len);
  const tr = c.map((x, i) => (i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c))));
  let atrV = 0, fu = 0, fl = 0;
  for (let i = 0; i < len; i++) {
    atrV = i < n ? (atrV * i + tr[i]) / (i + 1) : (atrV * (n - 1) + tr[i]) / n;
    const mid = (c[i].h + c[i].l) / 2;
    const bu = mid + mult * atrV;
    const bl = mid - mult * atrV;
    if (i === 0) { fu = bu; fl = bl; continue; }
    fu = bu < fu || c[i - 1].c > fu ? bu : fu;
    fl = bl > fl || c[i - 1].c < fl ? bl : fl;
    dir[i] = dir[i - 1] === 1 ? (c[i].c < fl ? -1 : 1) : c[i].c > fu ? 1 : -1;
    if (i >= n) line[i] = dir[i] === 1 ? fl : fu;
  }
  return { dir, line };
}

function ichimoku(c: Candle[]) {
  const len = c.length;
  const mid = (i: number, p: number) => {
    if (i < p - 1) return null;
    let hi = -Infinity, lo = Infinity;
    for (let j = i - p + 1; j <= i; j++) { hi = Math.max(hi, c[j].h); lo = Math.min(lo, c[j].l); }
    return (hi + lo) / 2;
  };
  const tenkan = N(len), kijun = N(len), spanA = N(len), spanB = N(len);
  for (let i = 0; i < len; i++) {
    tenkan[i] = mid(i, 9);
    kijun[i] = mid(i, 26);
    // облакът „днес“ е изчислен преди 26 периода
    const k = i - 26;
    if (k >= 0) {
      const t = mid(k, 9), kj = mid(k, 26), b = mid(k, 52);
      spanA[i] = t != null && kj != null ? (t + kj) / 2 : null;
      spanB[i] = b;
    }
  }
  return { tenkan, kijun, spanA, spanB };
}

function obvSeries(c: Candle[]) {
  const out: number[] = [0];
  for (let i = 1; i < c.length; i++) out.push(out[i - 1] + (c[i].c > c[i - 1].c ? c[i].v : c[i].c < c[i - 1].c ? -c[i].v : 0));
  return out;
}

function mfi(c: Candle[], n = 14) {
  const out = N(c.length);
  const tp = c.map((x) => (x.h + x.l + x.c) / 3);
  for (let i = n; i < c.length; i++) {
    let pos = 0, neg = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const f = tp[j] * c[j].v;
      if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f;
    }
    out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
  }
  return out;
}

const fmt = (v: number | null | undefined, d = 1) => (v == null || !isFinite(v) ? "—" : v.toFixed(d));

export function computeTechnicals(c: Candle[], tr: Tr = translator("bg")): Technicals {
  const len = c.length;
  const closes = c.map((x) => x.c);
  const hasVol = c.slice(-30).some((x) => x.v > 0);
  const R = rsi(closes, 14);
  const M = macd(closes);
  const S = stochastic(c);
  const W = williams(c);
  const C = cci(c);
  const A = adx(c);
  const ST = supertrend(c);
  const I = ichimoku(c);
  const B = bollinger(closes, 20, 2);
  const OBV = obvSeries(c);
  const obvMa = sma(OBV, 20);
  const MF = hasVol ? mfi(c) : N(len);
  const maDefs = [
    ...[10, 20, 50, 100, 200].map((p) => ({ name: `SMA ${p}`, s: sma(closes, p) })),
    ...[10, 20, 50, 100, 200].map((p) => ({ name: `EMA ${p}`, s: ema(closes, p) })),
  ];

  // Гласуване във всеки ден (за консенсус серията)
  const votesAt = (i: number): Vote[] => {
    const v: Vote[] = [];
    const x = closes[i];
    if (R[i] != null) v.push((R[i] as number) < 30 ? "buy" : (R[i] as number) > 70 ? "sell" : "neutral");
    if (M.hist[i] != null) v.push((M.line[i] as number) > (M.signal[i] as number) ? "buy" : "sell");
    if (S.K[i] != null && S.D[i] != null) {
      const k = S.K[i] as number, d = S.D[i] as number;
      v.push(k < 20 && k > d ? "buy" : k > 80 && k < d ? "sell" : "neutral");
    }
    if (W[i] != null) v.push((W[i] as number) < -80 ? "buy" : (W[i] as number) > -20 ? "sell" : "neutral");
    if (C[i] != null) v.push((C[i] as number) < -100 ? "buy" : (C[i] as number) > 100 ? "sell" : "neutral");
    if (A.ADX[i] != null) v.push((A.ADX[i] as number) < 20 ? "neutral" : (A.PDI[i] as number) > (A.MDI[i] as number) ? "buy" : "sell");
    if (ST.line[i] != null) v.push(ST.dir[i] === 1 ? "buy" : "sell");
    if (I.spanA[i] != null && I.spanB[i] != null && I.tenkan[i] != null && I.kijun[i] != null) {
      const top = Math.max(I.spanA[i] as number, I.spanB[i] as number);
      const bot = Math.min(I.spanA[i] as number, I.spanB[i] as number);
      v.push(x > top && (I.tenkan[i] as number) > (I.kijun[i] as number) ? "buy" : x < bot && (I.tenkan[i] as number) < (I.kijun[i] as number) ? "sell" : "neutral");
    }
    if (B.upper[i] != null) v.push(x < (B.lower[i] as number) ? "buy" : x > (B.upper[i] as number) ? "sell" : "neutral");
    if (hasVol && obvMa[i] != null) v.push(OBV[i] > (obvMa[i] as number) ? "buy" : "sell");
    if (MF[i] != null) v.push((MF[i] as number) < 20 ? "buy" : (MF[i] as number) > 80 ? "sell" : "neutral");
    for (const m of maDefs) if (m.s[i] != null) v.push(x > (m.s[i] as number) ? "buy" : "sell");
    return v;
  };

  const consensus = N(len);
  for (let i = 60; i < len; i++) {
    const v = votesAt(i);
    if (v.length >= 8) consensus[i] = (v.filter((x) => x === "buy").length - v.filter((x) => x === "sell").length) / v.length;
  }

  // Описателни показания за последния ден
  const i = len - 1;
  const x = closes[i];
  const rd: IndicatorReading[] = [];
  const r = R[i];
  rd.push({ name: "RSI (14)", group: "Осцилатори", value: fmt(r, 0), vote: r != null && r < 30 ? "buy" : r != null && r > 70 ? "sell" : "neutral", note: r == null ? "" : r > 70 ? "Прекупен" : r < 30 ? "Препродаден" : "В нормален диапазон" });
  rd.push({ name: "MACD (12,26,9)", group: "Осцилатори", value: fmt(M.hist[i], 3), vote: (M.line[i] ?? 0) > (M.signal[i] ?? 0) ? "buy" : "sell", note: (M.line[i] ?? 0) > (M.signal[i] ?? 0) ? "Линията е над сигналната" : "Линията е под сигналната" });
  rd.push({ name: "Stochastic (14,3)", group: "Осцилатори", value: `${fmt(S.K[i], 0)} / ${fmt(S.D[i], 0)}`, vote: (S.K[i] ?? 50) < 20 && (S.K[i] ?? 0) > (S.D[i] ?? 0) ? "buy" : (S.K[i] ?? 50) > 80 && (S.K[i] ?? 0) < (S.D[i] ?? 0) ? "sell" : "neutral", note: (S.K[i] ?? 50) > 80 ? "Зона на прекупеност" : (S.K[i] ?? 50) < 20 ? "Зона на препроданост" : "Неутрално" });
  rd.push({ name: "Williams %R (14)", group: "Осцилатори", value: fmt(W[i], 0), vote: (W[i] ?? -50) < -80 ? "buy" : (W[i] ?? -50) > -20 ? "sell" : "neutral", note: (W[i] ?? -50) < -80 ? "Препродаден" : (W[i] ?? -50) > -20 ? "Прекупен" : "Неутрално" });
  rd.push({ name: "CCI (20)", group: "Осцилатори", value: fmt(C[i], 0), vote: (C[i] ?? 0) < -100 ? "buy" : (C[i] ?? 0) > 100 ? "sell" : "neutral", note: (C[i] ?? 0) > 100 ? "Силно над средното" : (C[i] ?? 0) < -100 ? "Силно под средното" : "Нормално" });
  if (hasVol) rd.push({ name: "MFI (14)", group: "Обем", value: fmt(MF[i], 0), vote: (MF[i] ?? 50) < 20 ? "buy" : (MF[i] ?? 50) > 80 ? "sell" : "neutral", note: "Парични потоци (цена × обем)" });
  if (hasVol) rd.push({ name: "OBV", group: "Обем", value: OBV[i] > (obvMa[i] ?? 0) ? "↑" : "↓", vote: OBV[i] > (obvMa[i] ?? 0) ? "buy" : "sell", note: OBV[i] > (obvMa[i] ?? 0) ? "Обемът подкрепя покупките" : "Обемът подкрепя продажбите" });
  const adxV = A.ADX[i];
  rd.push({ name: "ADX (14)", group: "Тренд", value: fmt(adxV, 0), vote: adxV == null || adxV < 20 ? "neutral" : (A.PDI[i] ?? 0) > (A.MDI[i] ?? 0) ? "buy" : "sell", note: adxV == null ? "" : adxV < 20 ? "Няма ясен тренд" : tr`${adxV > 40 ? tr("Много силен") : tr("Силен")} тренд ${(A.PDI[i] ?? 0) > (A.MDI[i] ?? 0) ? tr("нагоре") : tr("надолу")}` });
  rd.push({ name: "Supertrend (10,3)", group: "Тренд", value: fmt(ST.line[i], x < 10 ? 4 : 2), vote: ST.dir[i] === 1 ? "buy" : "sell", note: ST.dir[i] === 1 ? "Възходящ режим" : "Низходящ режим" });
  const top = Math.max(I.spanA[i] ?? -Infinity, I.spanB[i] ?? -Infinity);
  const bot = Math.min(I.spanA[i] ?? Infinity, I.spanB[i] ?? Infinity);
  rd.push({ name: "Ichimoku облак", group: "Тренд", value: x > top ? "над облака" : x < bot ? "под облака" : "в облака", vote: x > top && (I.tenkan[i] ?? 0) > (I.kijun[i] ?? 0) ? "buy" : x < bot && (I.tenkan[i] ?? 0) < (I.kijun[i] ?? 0) ? "sell" : "neutral", note: `Tenkan ${(I.tenkan[i] ?? 0) > (I.kijun[i] ?? 0) ? tr("над") : tr("под")} Kijun` });
  const pb = B.upper[i] != null ? (x - (B.lower[i] as number)) / ((B.upper[i] as number) - (B.lower[i] as number)) : null;
  rd.push({ name: "Bollinger (20,2)", group: "Тренд", value: pb == null ? "—" : `${(pb * 100).toFixed(0)}%`, vote: pb != null && pb < 0 ? "buy" : pb != null && pb > 1 ? "sell" : "neutral", note: "Позиция в канала (0% долна, 100% горна лента)" });
  for (const m of maDefs) {
    const v = m.s[i];
    if (v == null) continue;
    rd.push({ name: m.name, group: "Средни", value: fmt(v, x < 10 ? 4 : 2), vote: x > v ? "buy" : "sell", note: x > v ? "Цената е над средната" : "Цената е под средната" });
  }

  const buy = rd.filter((r) => r.vote === "buy").length;
  const sell = rd.filter((r) => r.vote === "sell").length;
  const neutral = rd.length - buy - sell;
  const score = Math.round(((buy - sell) / rd.length) * 100);
  const label = score >= 50 ? "Силно купуване" : score >= 15 ? "Купуване" : score <= -50 ? "Силно продаване" : score <= -15 ? "Продаване" : "Неутрално";

  // Класически пивоти от предишния ден
  const pv = c[len - 2] || c[len - 1];
  const P = (pv.h + pv.l + pv.c) / 3;
  const pivots = { p: P, r1: 2 * P - pv.l, s1: 2 * P - pv.h, r2: P + (pv.h - pv.l), s2: P - (pv.h - pv.l), r3: pv.h + 2 * (P - pv.l), s3: pv.l - 2 * (pv.h - P) };

  // Фибоначи за последните ~6 месеца
  const win = c.slice(-126);
  const hi = Math.max(...win.map((x) => x.h));
  const lo = Math.min(...win.map((x) => x.l));
  const fib = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map((f) => ({ level: `${(f * 100).toFixed(1)}%`, price: hi - (hi - lo) * f }));

  return { readings: rd, summary: { buy, sell, neutral, score, label }, pivots, fib, consensus };
}
