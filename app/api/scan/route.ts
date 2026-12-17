import { NextResponse } from "next/server";
import { scanUniverse } from "@/lib/scan";
import { cryptoFearGreed, getHistory } from "@/lib/market";
import { CLASS_LABEL, AssetClass } from "@/lib/universe";

export const dynamic = "force-dynamic";

export async function GET() {
  const [rows, fng, vix] = await Promise.all([
    scanUniverse(),
    cryptoFearGreed(),
    getHistory("^VIX", "1y").catch(() => null),
  ]);
  const classes = (Object.keys(CLASS_LABEL) as AssetClass[])
    .map((cls) => {
      const r = rows.filter((x) => x.cls === cls);
      if (!r.length) return null;
      return {
        cls,
        label: CLASS_LABEL[cls],
        avgScore: Math.round(r.reduce((a, b) => a + b.score, 0) / r.length),
        breadth: r.filter((x) => x.score > 0).length / r.length,
        best: r[0],
        count: r.length,
      };
    })
    .filter(Boolean);
  const vixLast = vix && !vix.demo ? vix.candles[vix.candles.length - 1].c : null;
  return NextResponse.json({
    rows,
    classes,
    fearGreed: fng,
    vix: vixLast,
    demo: rows.some((r) => r.demo),
    at: Date.now(),
  });
}
