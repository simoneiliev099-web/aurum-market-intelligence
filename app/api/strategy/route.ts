import { NextResponse } from "next/server";
import { getStrategy } from "@/lib/strategy";

export const dynamic = "force-dynamic";
export const GET = async () => NextResponse.json(await getStrategy());
