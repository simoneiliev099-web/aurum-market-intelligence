import { NextResponse } from "next/server";
import { fxRate } from "@/lib/quotes";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams, from = u.get("from") || "", to = u.get("to") || "";
  if (!/^[A-Za-z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return NextResponse.json({ error: "Непозната валута" }, { status: 400 });
  const rate = await fxRate(from, to).catch(() => null);
  return NextResponse.json({ rate }, { status: rate ? 200 : 502 });
}
