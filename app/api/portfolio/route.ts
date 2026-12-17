import { NextResponse } from "next/server";
import { editPositions, livePortfolio, savePosition } from "@/lib/portfolio";

export const dynamic = "force-dynamic";
export const GET = async () => NextResponse.json(await livePortfolio());
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const error = b && typeof b === "object" ? await savePosition(b) : "Празна заявка.";
  return NextResponse.json({ error }, { status: error ? 400 : 200 });
}
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const ok = await editPositions((l) => { const i = l.findIndex((p) => p.id === id); if (i >= 0) l.splice(i, 1); return i >= 0; });
  return NextResponse.json({ error: ok ? null : "Тази позиция вече я няма." }, { status: ok ? 200 : 404 });
}
