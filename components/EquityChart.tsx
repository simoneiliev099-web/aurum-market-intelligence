"use client";
import { useTr } from "@/components/Lang";
import { useRef, useState } from "react";

export interface EquityLine { key: string; name: string; color: string; points: number[] }
const W = 900, H = 340, L = 60, R = 16, T = 16, B = 28;
const usd = (v: number) => `$${(v * 10000).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

/** Колко щяха да станат $10,000. Скалата е логаритмична: равни стъпки = равни проценти. */
export default function EquityChart({ days, lines }: { days: number[]; lines: EquityLine[] }) {
  const tr = useTr();
  const [i, setI] = useState<number | null>(null), box = useRef<SVGSVGElement>(null), n = days.length;
  const all = lines.flatMap((l) => l.points), lo = Math.log(Math.min(...all) * 0.95), hi = Math.log(Math.max(...all) * 1.08);
  const x = (k: number) => L + ((days[k] - days[0]) / (days[n - 1] - days[0])) * (W - L - R), y = (v: number) => T + (1 - (Math.log(v) - lo) / (hi - lo)) * (H - T - B);
  const ticks = [0.25, 0.5, 1, 2, 4, 8, 16, 32].filter((v) => Math.log(v) > lo && Math.log(v) < hi);
  const years = days.map((d, k) => ({ y: new Date(d * 864e5).getUTCFullYear(), k })).filter((a, k, l) => k > 0 && a.y !== l[k - 1].y && a.y % 4 === 0);
  const move = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    let a = 0, b = n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (x(m) < px) a = m; else b = m; }
    setI(px - x(a) < x(b) - px ? a : b);
  };
  const at = i ?? n - 1;
  return (
    <div>
      <div className="legend num">
        <span className="faint">{new Date(days[at] * 864e5).toLocaleDateString(tr("bg-BG"), { month: "long", year: "numeric" })}</span>
        {lines.map((l) => <span key={l.key}><i style={{ background: l.color }} />{l.name}: <b>{usd(l.points[at])}</b></span>)}
      </div>
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", touchAction: "pan-y" }} role="img" tabIndex={0}
        aria-label={tr`Колко щяха да станат $10,000. ${lines.map((l) => `${l.name}: ${usd(l.points[n - 1])}`).join(", ")}`}
        onPointerMove={move} onPointerLeave={() => setI(null)} onBlur={() => setI(null)}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") setI(Math.max(0, at - 4)); if (e.key === "ArrowRight") setI(Math.min(n - 1, at + 4)); }}>
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.06)" /><text x={L - 8} y={y(v) + 4} fill="#9a958a" fontSize="12" textAnchor="end">{usd(v)}</text></g>)}
        {years.map((a) => <text key={a.y} x={x(a.k)} y={H - 6} fill="#9a958a" fontSize="12" textAnchor="middle">{a.y}</text>)}
        {lines.map((l) => <polyline key={l.key} fill="none" stroke={l.color} strokeWidth="2" strokeLinejoin="round" points={l.points.map((v, k) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} />)}
        {i !== null && <><line x1={x(i)} x2={x(i)} y1={T} y2={H - B} stroke="rgba(255,255,255,.3)" />{lines.map((l) => <circle key={l.key} cx={x(i)} cy={y(l.points[i])} r="4.5" fill={l.color} stroke="#141316" strokeWidth="2" />)}</>}
      </svg>
    </div>
  );
}
