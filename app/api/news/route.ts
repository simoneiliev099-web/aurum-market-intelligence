import { NextResponse } from "next/server";
import { worldNews } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await worldNews().catch(() => []);
  return NextResponse.json({ items });
}
