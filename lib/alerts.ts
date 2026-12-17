import "server-only";
import type { Brain } from "./brain";
import { touched } from "./alertRules";
import { earningsDate } from "./extras";
import { fmtPrice } from "./format";
import { type Tr, translator } from "./i18n";
import { send } from "./notify";
import { getSettings } from "./settings";
import { editPositions, listPositions } from "./portfolio";
import { getQuote } from "./quotes";
import { readStore, writeStore } from "./store";

export interface Alert { id: string; at: number; title: string; body: string; path: string; sent: boolean; en?: { title: string; body: string } }
export const getAlerts = async () => (await readStore<Alert[]>("alerts.json")) || [];

/** Sent in the chosen language, stored in both. */
async function push(list: Alert[], id: string, path: string, say: (tr: Tr) => { title: string; body: string }) {
  if (list.some((x) => x.id === id)) return; // всяко известие идва само веднъж
  const bg = say(translator("bg")), en = say(translator("en")), a = (await getSettings()).lang === "en" ? en : bg;
  const r = await send(a.title, a.body, path);
  list.unshift({ id, path, ...bg, en, at: Date.now(), sent: r.windows || r.telegram });
  await writeStore("alerts.json", list.slice(0, 300));
}

let busy = false;
export async function checkAlerts(brain: Brain | null) {
  if (busy) return;
  busy = true;
  try {
    const list = await getAlerts(), pos = await listPositions(), done = new Map<string, number>();
    for (const p of pos) {
      const began = Date.now(), q = await getQuote(p.symbol).catch(() => null), path = `/asset/${encodeURIComponent(p.symbol)}`;
      if (q) {
        const t = touched(p, q.bars, q.price, q.at), money = (v: number) => fmtPrice(v, p.cls === "forex" ? "" : p.currency);
        if (t.stop) await push(list, `${p.id}-stop-${p.stop}`, path, (tr) => ({ title: tr`${tr(p.name)}: стигна стопа`, body: tr`Цената докосна твоя стоп ${money(p.stop!)}. Сега е ${money(q.price)}. Провери сделката при брокера си.` }));
        if (t.target) await push(list, `${p.id}-target-${p.target}`, path, (tr) => ({ title: tr`${tr(p.name)}: стигна целта`, body: tr`Цената докосна твоята цел ${money(p.target!)}. Сега е ${money(q.price)}.` }));
        done.set(p.id, Math.min(began, Math.max(p.checked, q.bars.at(-1)?.t ?? p.checked))); // последният бар още се пълни, затова го гледаме пак
      }
      if (p.cls === "stock") {
        const e = await earningsDate(p.symbol).catch(() => null), days = e ? Math.ceil((Date.parse(e) - Date.now()) / 864e5) : 99;
        if (days >= 0 && days <= 3) await push(list, `earn-${p.symbol}-${e}`, path, (tr) => ({ title: tr`${tr(p.name)}: наближава отчет`, body: tr`Очаква се на ${new Date(e!).toLocaleDateString(tr("bg-BG"))}. Цената може рязко да се промени.` }));
      }
    }
    if (done.size) await editPositions((l) => { for (const p of l) { const c = done.get(p.id); if (c && c > p.checked) p.checked = c - 1; } });
    for (const r of brain?.rows || []) for (const [m, h] of [[r.m5, 5], [r.m20, 20]] as const) {
      if (!m.reliable) continue;
      const key = `signal-${r.symbol}-${h}-${m.diff > 0 ? "up" : "down"}-`;
      if (list.some((a) => a.id.startsWith(key) && Date.now() - a.at < 7 * 864e5)) continue;
      await push(list, key + brain!.day, `/asset/${encodeURIComponent(r.symbol)}`, (tr) => ({ title: tr`Нов надежден сигнал: ${tr(r.name)}`, body: tr`Моделът очаква ${m.diff > 0 ? tr("покачване") : tr("спад")} за ${h} търговски дни. Виж защо, преди да решиш.` }));
    }
  } finally { busy = false; }
}
