import { NextResponse } from "next/server";
import { getPaper, resetPaper } from "@/lib/paper";

export const dynamic = "force-dynamic";
export const GET = async () => NextResponse.json(await getPaper());
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (!b || b.reset !== true) return NextResponse.json({ error: "Празна заявка." }, { status: 400 });
  await resetPaper();
  return NextResponse.json({ error: null });
}
