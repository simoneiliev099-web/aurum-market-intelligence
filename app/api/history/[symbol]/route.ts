import { NextResponse } from "next/server";
import { getHistory } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await ctx.params;
  const h = await getHistory(decodeURIComponent(symbol).toUpperCase(), "5y").catch(() => null);
  if (!h) return NextResponse.json({ error: "Няма данни" }, { status: 404 });
  return NextResponse.json({ symbol: h.symbol, name: h.name, demo: h.demo, points: h.candles.map((c) => [c.t, c.c]) });
}
