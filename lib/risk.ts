/**
 * Защита за сделките за деня. Само прости правила, които се проверяват в теста (../aurum-research/bt/day1.cjs).
 * Всичко ползва само цени отпреди влизането, освен самия ден на сделката.
 */
export interface Bar { o: number; h: number; l: number; c: number }

/** Обичаен размах в рамките на деня: средно (връх − дъно) / отваряне за последните 20 дни до сигнала. */
export function typicalRange(c: Bar[], i: number, n = 20): number {
  let s = 0, k = 0;
  for (let j = Math.max(0, i - n + 1); j <= i; j++) if (c[j].o > 0) { s += (c[j].h - c[j].l) / c[j].o; k++; }
  return k ? s / k : 0;
}

/**
 * Сделка за деня: влиза при отварянето, излиза при затварянето. Със стоп на stop (дял от цената, 0 = без стоп).
 * Влизаме на самото отваряне, затова скок през нощта не може да прескочи стопа. С дневни цени не знаем дали
 * стопът е ударен преди или след движението в наша полза, затова приемаме по-лошото: ударен ли е, излизаме на стопа.
 */
export function dayTrade(b: Bar, dir: number, stop: number, cost: number): { ret: number; exit: number; stopped: boolean } {
  let exit = b.c, stopped = false;
  if (stop > 0) {
    const level = b.o * (1 - dir * stop);
    if (dir > 0 ? b.l <= level : b.h >= level) { exit = level; stopped = true; }
  }
  return { ret: dir * (exit / b.o - 1) - cost, exit, stopped };
}

/** Колко от обичайната сума да влезе: по-малко, когато активът или целият пазар (VIX) са нервни. Между 25% и 100%. */
export function sizeFactor(range: number, vix: number): number {
  const own = range > 0 ? Math.min(1, 0.02 / range) : 1, market = vix >= 30 ? 0.5 : vix >= 20 ? 0.75 : 1;
  return Math.max(0.25, own * market);
}
