"use client";
import { useTr } from "@/components/Lang";
import type { Kind } from "@/lib/journal";
import { SAFETY, SAFETY_OF } from "@/lib/safety";

/** Етикет „Най-сигурно / По-сигурно / Рисково“. Обяснението е в подсказката. */
export default function SafetyBadge({ kind }: { kind: Kind }) {
  const tr = useTr(), s = SAFETY[SAFETY_OF[kind]];
  return <span className={`badge tone-${s.tone}`} title={tr(s.why)}>{tr(s.label)}</span>;
}
