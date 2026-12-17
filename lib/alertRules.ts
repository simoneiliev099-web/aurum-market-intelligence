/** Кое ниво е докоснато след последната проверка. Чиста сметка, без мрежа. */
export interface Bar { t: number; h: number; l: number }
export function touched(p: { dir: 1 | -1; stop: number | null; target: number | null; checked: number }, bars: Bar[], price: number, at: number) {
  const seen = bars.filter((b) => b.t > p.checked);
  if (at > p.checked && price > 0) seen.push({ t: at, h: price, l: price });
  const lo = Math.min(...seen.map((b) => b.l)), hi = Math.max(...seen.map((b) => b.h)), any = seen.length > 0;
  return {
    stop: any && p.stop !== null && (p.dir > 0 ? lo <= p.stop : hi >= p.stop),
    target: any && p.target !== null && (p.dir > 0 ? hi >= p.target : lo <= p.target),
  };
}
