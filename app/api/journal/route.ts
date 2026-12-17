import { NextResponse } from "next/server";
import { getJournal } from "@/lib/journal";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getJournal());
}
