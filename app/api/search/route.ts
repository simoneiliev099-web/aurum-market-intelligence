import { NextResponse } from "next/server";
import { searchSymbols } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() || "";
  if (q.length < 1) return NextResponse.json({ results: [] });
  return NextResponse.json({ results: await searchSymbols(q) });
}
