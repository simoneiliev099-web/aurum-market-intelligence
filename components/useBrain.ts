"use client";
import { useEffect, useState } from "react";
import type { AssetModel, Brain } from "@/lib/brain";

export interface BrainState { brain: Brain | null; building: boolean; error: string | null }

/** Зарежда модела и пита отново, докато се изчислява. */
export function useBrain(): BrainState {
  const [s, setS] = useState<BrainState>({ brain: null, building: true, error: null });
  useEffect(() => {
    let on = true, id: ReturnType<typeof setTimeout>;
    const load = async () => {
      const d: BrainState | null = await fetch("/api/brain").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!on) return;
      if (d) setS(d);
      id = setTimeout(load, !d?.brain || d.building ? 10_000 : 10 * 60_000);
    };
    load();
    return () => { on = false; clearTimeout(id); };
  }, []);
  return s;
}

/** „По-силен от X%“: самият актив не се брои, затова най-много 99%. */
export const rankPc = (v: number) => `${Math.min(99, Math.round(v * 100))}%`;
export const pc = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
/** Шансът в посоката, в която сочи моделът. */
export const chance = (m: AssetModel) => (m.diff >= 0 ? { up: true, p: m.p, usual: m.base } : { up: false, p: 1 - m.p, usual: 1 - m.base });
