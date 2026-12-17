import { NextResponse } from "next/server";
import { headlineEffects } from "@/lib/ai";
import { assetNews, worldNews } from "@/lib/market";
import { guessClass, UNIVERSE } from "@/lib/universe";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const symbol = new URL(req.url).searchParams.get("symbol")?.toUpperCase() || null;
  const name = UNIVERSE.find((u) => u.symbol === symbol)?.name || symbol || "";
  const items = (await (symbol ? assetNews(symbol, name, guessClass(symbol)) : worldNews()).catch(() => [])).slice(0, 30);
  const r = items.length ? await headlineEffects(symbol ? name : "stock and crypto markets", items.map((n) => n.title)) : null;
  if (!r) return NextResponse.json({ model: null, items: [], good: 0, bad: 0, count: 0 });
  const v = r.effects.filter((x): x is number => x !== null);
  return NextResponse.json({
    model: r.model,
    items: items.map((n, i) => ({ title: n.title, effect: r.effects[i] })),
    good: v.filter((x) => x > 0).length,
    bad: v.filter((x) => x < 0).length,
    count: v.length,
  });
}
