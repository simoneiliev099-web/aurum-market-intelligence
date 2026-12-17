import type { Tr } from "./i18n";

// Вграден безплатен анализатор: пише отчет на български от данните, без външен AI.
// Работи винаги, без интернет ключове. Правилата са прозрачни и детерминирани.

const pct = (v: number | null | undefined, d = 1) => (v == null || !isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(d)}%`);
const num = (v: number | null | undefined) =>
  v == null || !isFinite(v) ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: v < 2 ? 4 : v < 50 ? 3 : 2 });
const P = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);

const FG: Record<string, string> = { "Extreme Fear": "силен страх", Fear: "страх", Neutral: "неутрално", Greed: "алчност", "Extreme Greed": "силна алчност" };
const CLS: Record<string, string> = { stock: "акция", crypto: "криптовалута", forex: "валутна двойка", commodity: "суровина", index: "индекс/ETF" };


export function localAssetReport(d: any, tr: Tr): string {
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
    const t = tr`моделът дава **${P(p)}** шанс цената да ${up ? tr("се качи") : tr("падне")} за ${days} (обичайно ${P(usual)})`;
    return m.reliable ? `**${up ? tr("По-вероятно нагоре") : tr("По-вероятно надолу")}**: ${t}.` : tr`**Няма надежден сигнал.** За справка, ${t}, но това не е доказано.`;
  };
  out.push(tr("## Накратко"));
  out.push(M ? [tr`- Следващите дни: ${say(M.m5, tr("5 търговски дни"))}`, tr`- Следващият месец: ${say(M.m20, tr("20 търговски дни"))}`, tr`- Сила: по-силен от **${P(Math.min(0.99, M.rank))}** от активите от същия вид (${tr(CLS[d.cls] || d.cls)}).`].join("\n") : tr("**Няма надежден сигнал.** Моделът още няма проверка за този актив."));
  if (q.earnings) out.push(tr`Следващ отчет (прогноза): **${q.earnings}**. Около него цената може да се движи рязко.`);

  out.push(tr("## Индикатори за дните напред"));
  out.push(tr`Сборът на индикаторите е **${S > 0 ? "+" : ""}${S}** за дни и **${L > 0 ? "+" : ""}${L}** за месеци (от -100 до +100). Той не е доказан и е само за ориентир.`);
  if (plan.direction === "wait") {
    out.push(tr("Индикаторите не сочат ясна посока."));
  } else {
    out.push(
      tr`Индикаторите сочат **${plan.direction === "long" ? tr("нагоре") : tr("надолу")}**. Примерни нива, не препоръка:`,
    );
    out.push(
      [
        tr`- Вход: около **${num(plan.entry)}**`,
        tr`- Стоп: **${num(plan.stop)}** (${pct(plan.direction === "long" ? -plan.riskPct : plan.riskPct)})`,
        tr`- Цел: **${num(plan.target)}** (${pct(plan.direction === "long" ? plan.rewardPct : -plan.rewardPct)})`,
        tr`- Съотношение печалба/риск: **${(plan.rr ?? 0).toFixed(1)} : 1**`,
        tr`- Шанс целта да се удари преди стопа до ${plan.holdDays} дни: **${P(plan.probTarget)}** (стопът: ${P(plan.probStop)})`,
      ].join("\n"),
    );
  }
  if (s.accuracy != null)
    out.push(
      tr`В миналото този сбор е познавал посоката за 5 дни в **${P(s.accuracy)}** от случаите (50% е хвърляне на монета).`,
    );

  out.push(tr("## Дългосрочно (месеци)"));
  const ch = q.changes || {};
  out.push(
    [
      tr`- Движение: 1 месец ${pct(ch.m1)}, 3 месеца ${pct(ch.m3)}, 1 година ${pct(ch.y1)}`,
      tr`- Цена ${q.price > (q.sma200 ?? Infinity) ? tr("над") : tr("под")} 200-дневната средна (${num(q.sma200)}), ${q.price > (q.sma50 ?? Infinity) ? tr("над") : tr("под")} 50-дневната (${num(q.sma50)})`,
      tr`- Годишна волатилност ${pct(q.annualVol, 0).replace("+", "")}, най-голям спад за година ${pct(q.maxDrawdown1y)}`,
      q.signalBacktest?.hitRate != null
        ? tr`- Дългосрочният сигнал е бил прав в ${P(q.signalBacktest.hitRate)} от случаите при база ${P(q.signalBacktest.baseRate)}`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
  );

  if (t.summary) {
    out.push(tr("## Индикатори"));
    out.push(
      tr`От ${t.summary.buy + t.summary.sell + t.summary.neutral} индикатора: **${t.summary.buy} за покупка**, **${t.summary.sell} за продажба**, ${t.summary.neutral} неутрални. Общо: **${tr(t.summary.label)}**.`,
    );
    const key = (t.readings || []).filter((r: any) => ["RSI (14)", "ADX (14)", "Supertrend (10,3)", "Ichimoku облак", "Stochastic (14,3)", "MACD (12,26,9)"].includes(r.name));
    if (key.length) out.push(key.map((r: any) => `- **${tr(r.name)}**: ${tr(r.value)}, ${tr(r.note).toLowerCase()}`).join("\n"));
  }

  out.push(tr("## Новини"));
  const tone = q.headlineSentiment;
  out.push(
    tone == null
      ? tr("Няма достатъчно заглавия за оценка.")
      : tr`Тонът на последните заглавия е **${tone > 0.1 ? tr("позитивен") : tone < -0.1 ? tr("негативен") : tr("смесен")}**. Най-новите:`,
  );
  if ((d.headlines || []).length) out.push((d.headlines as string[]).slice(0, 6).map((h) => `- ${h}`).join("\n"));

  out.push(tr("## Ключови нива"));
  const pv = q.pivots;
  out.push(
    [
      tr`- Подкрепа (60 дни): **${num(q.support60d)}**, съпротива: **${num(q.resistance60d)}**`,
      pv ? tr`- Пивоти за днес: S1 ${num(pv.s1)}, P ${num(pv.p)}, R1 ${num(pv.r1)}` : "",
      q.fib618 != null ? tr`- Фибоначи 61.8% (6 месеца): ${num(q.fib618)}` : "",
      tr`- 52 седмици: ${num(q.low52w)} до ${num(q.high52w)}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  if (d.position) {
    const p = d.position;
    const mc = p.monteCarlo || {};
    out.push(tr("## Твоята инвестиция"));
    const spy = p.benchmarksSamePeriodPct?.["S&P 500"];
    out.push(
      tr`Вложил си ${p.invested} ${p.currency} при цена ${num(p.buyPrice)}. Сега позицията е **${p.returnPct > 0 ? "+" : ""}${p.returnPct}%**${
        spy != null ? tr` срещу ${spy > 0 ? "+" : ""}${spy}% за S&P 500 за същия период` : ""
      }.`,
    );
    if (mc.probInProfit) {
      out.push(
        Object.entries(mc.probInProfit)
          .map(([k, v]) => tr`- Шанс за печалба след ${k}: **${v}%**`)
          .join("\n"),
      );
    }
    if (mc.breakEven && typeof mc.breakEven === "object")
      out.push(tr`До нулата: шанс ${mc.breakEven.probWithin3y}% в рамките на 3 години${mc.breakEven.medianDays ? tr`, типично около ${Math.round(mc.breakEven.medianDays / 21)} месеца` : ""}.`);
  }

  out.push(tr("## Рискове"));
  const risks: string[] = [];
  if ((q.annualVol ?? 0) > 0.6) risks.push(tr("Много висока волатилност: движения от 5-10% за ден са нормални. Влагай малка част от капитала."));
  if ((q.rsi14 ?? 50) > 70) risks.push(tr("Активът е прекупен (RSI над 70): възможна е корекция дори при добър тренд."));
  if ((q.rsi14 ?? 50) < 30) risks.push(tr("Активът е препродаден: може да отскочи, но и падащ нож е реален риск."));
  if (d.cls === "forex") risks.push(tr("Валутите се движат силно около решения на централните банки и данни за инфлацията. Следи календара."));
  if (d.cls === "crypto") risks.push(tr("Крипто реагира силно на регулации, хакове и общия апетит за риск (Nasdaq, долар)."));
  if (d.cls === "stock") risks.push(tr("Отчетите за печалбата могат да променят цената с 10%+ за една нощ."));
  risks.push(tr("Моделите се учат от миналото. Неочаквани събития (война, регулация, скандал) не са в тях."));
  out.push(risks.map((r) => `- ${r}`).join("\n"));

  out.push("---");
  out.push(tr("_Вграден анализатор (безплатен, без интернет AI). Анализ, не финансов съвет._"));
  return out.join("\n\n");
}

export function localMarketReport(d: any, tr: Tr): string {
  const rows: any[] = d.scan || [];
  const out: string[] = [];
  const by = (k: string) => {
    const m = new Map<string, any[]>();
    rows.forEach((r) => m.set(r.c, [...(m.get(r.c) || []), r]));
    return [...m.entries()]
      .map(([c, rs]) => ({ c, n: rs.length, avg: rs.reduce((a, r) => a + r[k], 0) / rs.length, pos: rs.filter((r) => r[k] > 0).length / rs.length }))
      .sort((a, b) => b.avg - a.avg);
  };
  const NAMES: Record<string, string> = { stock: tr("Акции"), crypto: tr("Крипто"), forex: "Forex", commodity: tr("Суровини"), index: tr("Индекси") };
  const g = d.gauges || {};

  out.push(tr("## Пазарът днес"));
  const longCls = by("score");
  const shortCls = by("ss");
  out.push(
    [
      g.vix ? tr`- VIX (страх на фондовия пазар): **${g.vix.toFixed(1)}**, ${g.vix < 15 ? tr("спокойно") : g.vix < 22 ? tr("нормално") : g.vix < 30 ? tr("нервно") : tr("паника")}` : "",
      g.cryptoFearGreed ? tr`- Крипто страх/алчност: **${g.cryptoFearGreed.value}** (${tr(FG[g.cryptoFearGreed.label] || g.cryptoFearGreed.label)})` : "",
      g.newsTone != null ? tr`- Тон на световните новини: **${g.newsTone > 0.05 ? tr("позитивен") : g.newsTone < -0.05 ? tr("негативен") : tr("смесен")}**` : "",
      tr`- Сканирани активи: ${rows.length}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  out.push(tr("## Къде е по-добре сега"));
  out.push(tr("**Дългосрочно (месеци):**"));
  out.push(longCls.map((c, i) => tr`${i + 1}. **${NAMES[c.c] || c.c}**: среден сигнал ${c.avg > 0 ? "+" : ""}${c.avg.toFixed(0)}, ${Math.round(c.pos * 100)}% в положителна зона`).join("\n"));
  out.push(tr("**Краткосрочно (дни):**"));
  out.push(shortCls.map((c, i) => tr`${i + 1}. **${NAMES[c.c] || c.c}**: среден сигнал ${c.avg > 0 ? "+" : ""}${c.avg.toFixed(0)}`).join("\n"));

  const I = d.ideas || {};
  out.push(tr("_Сборът на индикаторите не е доказан и е само за ориентир._"));
  out.push(tr("## Надеждни сигнали"));
  out.push((I.reliable || []).length ? I.reliable.map((r: any) => tr`- **${tr(r.n)}**: ${P(r.p)} шанс да ${r.up ? tr("се качи") : tr("падне")} за ${r.days} търговски дни (обичайно ${P(r.usual)})`).join("\n") : tr("Днес няма нито един с доказано предимство."));
  out.push(tr("## Най-силните акции за последната година"));
  out.push((I.strong || []).length ? I.strong.map((r: any) => tr`- **${tr(r.n)}**: по-силна от ${P(Math.min(0.99, r.rank))} от акциите, за 1 година ${pct(r.y1, 0)}`).join("\n") : tr("Моделът още се изчислява."));
  out.push(tr("## Най-слабите акции"));
  out.push((I.weak || []).length ? I.weak.map((r: any) => tr`- **${tr(r.n)}**: по-силна само от ${P(Math.min(0.99, r.rank))} от акциите, за 1 година ${pct(r.y1, 0)}`).join("\n") : tr("Моделът още се изчислява."));

  if ((g.topHeadlines || []).length) {
    out.push(tr("## Водещи новини"));
    out.push((g.topHeadlines as string[]).slice(0, 8).map((h) => `- ${h}`).join("\n"));
  }
  out.push("---");
  out.push(tr("_Вграден анализатор (безплатен). Сигналите са статистика върху миналото, не гаранция. Не финансов съвет._"));
  return out.join("\n\n");
}
