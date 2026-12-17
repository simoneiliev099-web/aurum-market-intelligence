import { NextResponse } from "next/server";
import { linkTelegram, send } from "@/lib/notify";
import { publicSettings, updateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const GET = async () => NextResponse.json(await publicSettings());
export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return NextResponse.json({ error: "Празна заявка." }, { status: 400 });
  if (b.action === "test") return NextResponse.json({ error: null, sent: await send("AURUM: пробно известие", "Работи! Така ще изглеждат известията.") });
  const error = b.action === "link" ? await linkTelegram(String(b.code || "")) : await updateSettings(b);
  return NextResponse.json({ error, settings: await publicSettings() }, { status: error ? 400 : 200 });
}
