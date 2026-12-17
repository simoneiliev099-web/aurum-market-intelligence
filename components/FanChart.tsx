"use client";
import { useTr } from "@/components/Lang";
// SVG „ветрило“ с перцентили на прогнозната стойност.
export default function FanChart({ days, p05, p25, p50, p75, p95, base, line, perYear }: {
  days: number[]; p05: number[]; p25: number[]; p50: number[]; p75: number[]; p95: number[]; base: number; line: number; perYear: number;
}) {
  const tr = useTr();
  const W = 640, H = 240, L = 54, R = 12, T = 12, B = 26;
  const maxY = Math.max(...p95.map((v) => v * base), line) * 1.03;
  const minY = Math.min(...p05.map((v) => v * base), line) * 0.97;
  const x = (d: number) => L + (d / days[days.length - 1]) * (W - L - R);
  const y = (v: number) => T + (1 - (v - minY) / (maxY - minY)) * (H - T - B);
  const path = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${x(days[i]).toFixed(1)},${y(v * base).toFixed(1)}`).join("");
  const band = (lo: number[], hi: number[]) =>
    path(hi) + lo.slice().reverse().map((v, j) => { const i = lo.length - 1 - j; return `L${x(days[i]).toFixed(1)},${y(v * base).toFixed(1)}`; }).join("") + "Z";
  const ticks = 4;
  const fmt = (v: number) => (v >= 10000 ? `${(v / 1000).toFixed(0)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(v < 10 ? 2 : 0));
  const yearsTotal = days[days.length - 1] / perYear;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }}>
      <defs>
        <linearGradient id="fanA" x1="0" x2="1"><stop offset="0" stopColor="#d4af37" stopOpacity=".05" /><stop offset="1" stopColor="#d4af37" stopOpacity=".16" /></linearGradient>
        <linearGradient id="fanB" x1="0" x2="1"><stop offset="0" stopColor="#d4af37" stopOpacity=".1" /><stop offset="1" stopColor="#d4af37" stopOpacity=".3" /></linearGradient>
      </defs>
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const v = minY + ((maxY - minY) * i) / ticks;
        return <g key={i}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.05)" /><text x={L - 8} y={y(v) + 4} fill="#6c685f" fontSize="11" textAnchor="end">{fmt(v)}</text></g>;
      })}
      {Array.from({ length: Math.round(yearsTotal * 2) + 1 }, (_, i) => {
        const d = (i * perYear) / 2;
        return <text key={i} x={x(d)} y={H - 6} fill="#6c685f" fontSize="11" textAnchor="middle">{i === 0 ? tr("днес") : tr`${i / 2}г`}</text>;
      })}
      <path d={band(p05, p95)} fill="url(#fanA)" />
      <path d={band(p25, p75)} fill="url(#fanB)" />
      <path d={path(p50)} fill="none" stroke="#f1d98a" strokeWidth="2" />
      <line x1={L} x2={W - R} y1={y(line)} y2={y(line)} stroke="#e8737d" strokeDasharray="4 4" strokeWidth="1.2" />
      <text x={W - R} y={y(line) - 6} fill="#e8737d" fontSize="11" textAnchor="end">{tr("вложено")}</text>
    </svg>
  );
}
