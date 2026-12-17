import { NextResponse } from "next/server";
import { getAlerts } from "@/lib/alerts";

export const dynamic = "force-dynamic";
export const GET = async () => NextResponse.json({ alerts: (await getAlerts()).slice(0, 50) });
