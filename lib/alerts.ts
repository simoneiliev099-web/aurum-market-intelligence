import "server-only";
import type { Brain } from "./brain";
import { touched } from "./alertRules";
import { earningsDate } from "./extras";
import { fmtPrice } from "./format";
import { send } from "./notify";
import { editPositions, listPositions } from "./portfolio";
import { getQuote } from "./quotes";
import { readStore, writeStore } from "./store";

export interface Alert { id: string; at: number; title: string; body: string; path: string; sent: boolean }
export const getAlerts = async () => (await readStore<Alert[]>("alerts.json")) || [];

async function push(list: Alert[], a: Omit<Alert, "at" | "sent">) {
  if (list.some((x) => x.id === a.id)) return; // всяко известие идва само веднъж
  const r = await send(a.title, a.body, a.path);
  list.unshift({ ...a, at: Date.now(), sent: r.windows || r.telegram });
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
        if (t.stop) await push(list, { id: `${p.id}-stop-${p.stop}`, title: `${p.name}: стигна стопа`, body: `Цената докосна твоя стоп ${money(p.stop!)}. Сега е ${money(q.price)}. Провери сделката при брокера си.`, path });
        if (t.target) await push(list, { id: `${p.id}-target-${p.target}`, title: `${p.name}: стигна целта`, body: `Цената докосна твоята цел ${money(p.target!)}. Сега е ${money(q.price)}.`, path });
        done.set(p.id, Math.min(began, Math.max(p.checked, q.bars.at(-1)?.t ?? p.checked))); // последният бар още се пълни, затова го гледаме пак
      }
      if (p.cls === "stock") {
        const e = await earningsDate(p.symbol).catch(() => null), days = e ? Math.ceil((Date.parse(e) - Date.now()) / 864e5) : 99;
        if (days >= 0 && days <= 3) await push(list, { id: `earn-${p.symbol}-${e}`, title: `${p.name}: наближава отчет`, body: `Очаква се на ${new Date(e!).toLocaleDateString("bg-BG")}. Цената може рязко да се промени.`, path });
      }
    }
    if (done.size) await editPositions((l) => { for (const p of l) { const c = done.get(p.id); if (c && c > p.checked) p.checked = c - 1; } });
    for (const r of brain?.rows || []) for (const [m, h] of [[r.m5, 5], [r.m20, 20]] as const) {
      if (!m.reliable) continue;
      const key = `signal-${r.symbol}-${h}-${m.diff > 0 ? "up" : "down"}-`;
      if (list.some((a) => a.id.startsWith(key) && Date.now() - a.at < 7 * 864e5)) continue;
      await push(list, { id: key + brain!.day, title: `Нов надежден сигнал: ${r.name}`, body: `Моделът очаква ${m.diff > 0 ? "покачване" : "спад"} за ${h} търговски дни. Виж защо, преди да решиш.`, path: `/asset/${encodeURIComponent(r.symbol)}` });
    }
  } finally { busy = false; }
}
