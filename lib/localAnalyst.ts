// Вграден безплатен анализатор: пише отчет на български от данните, без външен AI.
// Работи винаги, без интернет ключове. Правилата са прозрачни и детерминирани.

const pct = (v: number | null | undefined, d = 1) => (v == null || !isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(d)}%`);
const num = (v: number | null | undefined) =>
  v == null || !isFinite(v) ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: v < 2 ? 4 : v < 50 ? 3 : 2 });
const P = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);

const CLS: Record<string, string> = { stock: "акция", crypto: "криптовалута", forex: "валутна двойка", commodity: "суровина", index: "индекс/ETF" };


export function localAssetReport(d: any): string {
  const q = d.quant || {};
  const s = q.short || {};
  const plan = s.plan || {};
  const t = q.technicals || {};
  const lt = q.compositeSignal || {};
  const L = lt.score ?? 0;
  const S = s.score ?? 0;
  const out: string[] = [];

  // Присъдата идва само от проверения модел, не от сбора на индикаторите
  const M = q.model;
  const say = (m: any, days: string) => {
    const up = m.diff >= 0, p = up ? m.p : 1 - m.p, usual = up ? m.base : 1 - m.base;
    const t = `моделът дава **${P(p)}** шанс цената да ${up ? "се качи" : "падне"} за ${days} (обичайно ${P(usual)})`;
    return m.reliable ? `**${up ? "По-вероятно нагоре" : "По-вероятно надолу"}**: ${t}.` : `**Няма надежден сигнал.** За справка, ${t}, но това не е доказано.`;
  };
  out.push("## Накратко");
  out.push(M ? [`- Следващите дни: ${say(M.m5, "5 търговски дни")}`, `- Следващият месец: ${say(M.m20, "20 търговски дни")}`, `- Сила: по-силен от **${P(Math.min(0.99, M.rank))}** от активите от същия вид (${CLS[d.cls] || d.cls}).`].join("\n") : "**Няма надежден сигнал.** Моделът още няма проверка за този актив.");
  if (q.earnings) out.push(`Следващ отчет (прогноза): **${q.earnings}**. Около него цената може да се движи рязко.`);

  out.push("## Индикатори за дните напред");
  out.push(`Сборът на индикаторите е **${S > 0 ? "+" : ""}${S}** за дни и **${L > 0 ? "+" : ""}${L}** за месеци (от -100 до +100). Той не е доказан и е само за ориентир.`);
  if (plan.direction === "wait") {
    out.push("Индикаторите не сочат ясна посока.");
  } else {
    out.push(
      `Индикаторите сочат **${plan.direction === "long" ? "нагоре" : "надолу"}**. Примерни нива, не препоръка:`,
    );
    out.push(
      [
        `- Вход: около **${num(plan.entry)}**`,
        `- Стоп: **${num(plan.stop)}** (${pct(plan.direction === "long" ? -plan.riskPct : plan.riskPct)})`,
        `- Цел: **${num(plan.target)}** (${pct(plan.direction === "long" ? plan.rewardPct : -plan.rewardPct)})`,
        `- Съотношение печалба/риск: **${(plan.rr ?? 0).toFixed(1)} : 1**`,
        `- Шанс целта да се удари преди стопа до ${plan.holdDays} дни: **${P(plan.probTarget)}** (стопът: ${P(plan.probStop)})`,
      ].join("\n"),
    );
  }
  if (s.accuracy != null)
    out.push(
      `В миналото този сбор е познавал посоката за 5 дни в **${P(s.accuracy)}** от случаите (50% е хвърляне на монета).`,
    );

  out.push("## Дългосрочно (месеци)");
  const ch = q.changes || {};
  out.push(
    [
      `- Движение: 1 месец ${pct(ch.m1)}, 3 месеца ${pct(ch.m3)}, 1 година ${pct(ch.y1)}`,
      `- Цена ${q.price > (q.sma200 ?? Infinity) ? "над" : "под"} 200-дневната средна (${num(q.sma200)}), ${q.price > (q.sma50 ?? Infinity) ? "над" : "под"} 50-дневната (${num(q.sma50)})`,
      `- Годишна волатилност ${pct(q.annualVol, 0).replace("+", "")}, най-голям спад за година ${pct(q.maxDrawdown1y)}`,
      q.signalBacktest?.hitRate != null
        ? `- Дългосрочният сигнал е бил прав в ${P(q.signalBacktest.hitRate)} от случаите при база ${P(q.signalBacktest.baseRate)}`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
  );

  if (t.summary) {
    out.push("## Индикатори");
    out.push(
      `От ${t.summary.buy + t.summary.sell + t.summary.neutral} индикатора: **${t.summary.buy} за покупка**, **${t.summary.sell} за продажба**, ${t.summary.neutral} неутрални. Общо: **${t.summary.label}**.`,
    );
    const key = (t.readings || []).filter((r: any) => ["RSI (14)", "ADX (14)", "Supertrend (10,3)", "Ichimoku облак", "Stochastic (14,3)", "MACD (12,26,9)"].includes(r.name));
    if (key.length) out.push(key.map((r: any) => `- **${r.name}**: ${r.value}, ${r.note.toLowerCase()}`).join("\n"));
  }

  out.push("## Новини");
  const tone = q.headlineSentiment;
  out.push(
    tone == null
      ? "Няма достатъчно заглавия за оценка."
      : `Тонът на последните заглавия е **${tone > 0.1 ? "позитивен" : tone < -0.1 ? "негативен" : "смесен"}**. Най-новите:`,
  );
  if ((d.headlines || []).length) out.push((d.headlines as string[]).slice(0, 6).map((h) => `- ${h}`).join("\n"));

  out.push("## Ключови нива");
  const pv = q.pivots;
  out.push(
    [
      `- Подкрепа (60 дни): **${num(q.support60d)}**, съпротива: **${num(q.resistance60d)}**`,
      pv ? `- Пивоти за днес: S1 ${num(pv.s1)}, P ${num(pv.p)}, R1 ${num(pv.r1)}` : "",
      q.fib618 != null ? `- Фибоначи 61.8% (6 месеца): ${num(q.fib618)}` : "",
      `- 52 седмици: ${num(q.low52w)} до ${num(q.high52w)}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  if (d.position) {
    const p = d.position;
    const mc = p.monteCarlo || {};
    out.push("## Твоята инвестиция");
    const spy = p.benchmarksSamePeriodPct?.["S&P 500"];
    out.push(
      `Вложил си ${p.invested} ${p.currency} при цена ${num(p.buyPrice)}. Сега позицията е **${p.returnPct > 0 ? "+" : ""}${p.returnPct}%**${
        spy != null ? ` срещу ${spy > 0 ? "+" : ""}${spy}% за S&P 500 за същия период` : ""
      }.`,
    );
    if (mc.probInProfit) {
      out.push(
        Object.entries(mc.probInProfit)
          .map(([k, v]) => `- Шанс за печалба след ${k}: **${v}%**`)
          .join("\n"),
      );
    }
    if (mc.breakEven && typeof mc.breakEven === "object")
      out.push(`До нулата: шанс ${mc.breakEven.probWithin3y}% в рамките на 3 години${mc.breakEven.medianDays ? `, типично около ${Math.round(mc.breakEven.medianDays / 21)} месеца` : ""}.`);
  }

  out.push("## Рискове");
  const risks: string[] = [];
  if ((q.annualVol ?? 0) > 0.6) risks.push("Много висока волатилност: движения от 5-10% за ден са нормални. Влагай малка част от капитала.");
  if ((q.rsi14 ?? 50) > 70) risks.push("Активът е прекупен (RSI над 70): възможна е корекция дори при добър тренд.");
  if ((q.rsi14 ?? 50) < 30) risks.push("Активът е препродаден: може да отскочи, но и падащ нож е реален риск.");
  if (d.cls === "forex") risks.push("Валутите се движат силно около решения на централните банки и данни за инфлацията. Следи календара.");
  if (d.cls === "crypto") risks.push("Крипто реагира силно на регулации, хакове и общия апетит за риск (Nasdaq, долар).");
  if (d.cls === "stock") risks.push("Отчетите за печалбата могат да променят цената с 10%+ за една нощ.");
  risks.push("Моделите се учат от миналото. Неочаквани събития (война, регулация, скандал) не са в тях.");
  out.push(risks.map((r) => `- ${r}`).join("\n"));

  out.push("---");
  out.push("_Вграден анализатор (безплатен, без интернет AI). Анализ, не финансов съвет._");
  return out.join("\n\n");
}

export function localMarketReport(d: any): string {
  const rows: any[] = d.scan || [];
  const out: string[] = [];
  const by = (k: string) => {
    const m = new Map<string, any[]>();
    rows.forEach((r) => m.set(r.c, [...(m.get(r.c) || []), r]));
    return [...m.entries()]
      .map(([c, rs]) => ({ c, n: rs.length, avg: rs.reduce((a, r) => a + r[k], 0) / rs.length, pos: rs.filter((r) => r[k] > 0).length / rs.length }))
      .sort((a, b) => b.avg - a.avg);
  };
  const NAMES: Record<string, string> = { stock: "Акции", crypto: "Крипто", forex: "Forex", commodity: "Суровини", index: "Индекси" };
  const g = d.gauges || {};

  out.push("## Пазарът днес");
  const longCls = by("score");
  const shortCls = by("ss");
  out.push(
    [
      g.vix ? `- VIX (страх на фондовия пазар): **${g.vix.toFixed(1)}**, ${g.vix < 15 ? "спокойно" : g.vix < 22 ? "нормално" : g.vix < 30 ? "нервно" : "паника"}` : "",
      g.cryptoFearGreed ? `- Крипто страх/алчност: **${g.cryptoFearGreed.value}** (${g.cryptoFearGreed.label})` : "",
      g.newsTone != null ? `- Тон на световните новини: **${g.newsTone > 0.05 ? "позитивен" : g.newsTone < -0.05 ? "негативен" : "смесен"}**` : "",
      `- Сканирани активи: ${rows.length}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  out.push("## Къде е по-добре сега");
  out.push("**Дългосрочно (месеци):**");
  out.push(longCls.map((c, i) => `${i + 1}. **${NAMES[c.c] || c.c}**: среден сигнал ${c.avg > 0 ? "+" : ""}${c.avg.toFixed(0)}, ${Math.round(c.pos * 100)}% в положителна зона`).join("\n"));
  out.push("**Краткосрочно (дни):**");
  out.push(shortCls.map((c, i) => `${i + 1}. **${NAMES[c.c] || c.c}**: среден сигнал ${c.avg > 0 ? "+" : ""}${c.avg.toFixed(0)}`).join("\n"));

  const I = d.ideas || {};
  out.push("_Сборът на индикаторите не е доказан и е само за ориентир._");
  out.push("## Надеждни сигнали");
  out.push((I.reliable || []).length ? I.reliable.map((r: any) => `- **${r.n}**: ${P(r.p)} шанс да ${r.up ? "се качи" : "падне"} за ${r.days} търговски дни (обичайно ${P(r.usual)})`).join("\n") : "Днес няма нито един с доказано предимство.");
  out.push("## Най-силните акции за последната година");
  out.push((I.strong || []).length ? I.strong.map((r: any) => `- **${r.n}**: по-силна от ${P(Math.min(0.99, r.rank))} от акциите, за 1 година ${pct(r.y1, 0)}`).join("\n") : "Моделът още се изчислява.");
  out.push("## Най-слабите акции");
  out.push((I.weak || []).length ? I.weak.map((r: any) => `- **${r.n}**: по-силна само от ${P(Math.min(0.99, r.rank))} от акциите, за 1 година ${pct(r.y1, 0)}`).join("\n") : "Моделът още се изчислява.");

  if ((g.topHeadlines || []).length) {
    out.push("## Водещи новини");
    out.push((g.topHeadlines as string[]).slice(0, 8).map((h) => `- ${h}`).join("\n"));
  }
  out.push("---");
  out.push("_Вграден анализатор (безплатен). Сигналите са статистика върху миналото, не гаранция. Не финансов съвет._");
  return out.join("\n\n");
}
