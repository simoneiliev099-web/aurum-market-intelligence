import { NextResponse } from "next/server";
import { assetExtras } from "@/lib/extras";
import { guessClass } from "@/lib/universe";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent((await ctx.params).symbol).toUpperCase();
  return NextResponse.json(await assetExtras(symbol, guessClass(symbol)));
}
