import { NextRequest, NextResponse } from "next/server";

/**
 * Сайтът слуша само на този компютър. Тук пазим от чужди страници, отворени в същия браузър:
 * приемаме само адреси localhost, а промени само от самия сайт.
 * Телефонът минава през отделна врата с парола (run.cjs), не направо оттук.
 */
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
export function proxy(req: NextRequest) {
  const no = (error: string) => NextResponse.json({ error }, { status: 403 });
  if (!LOCAL.test(req.headers.get("host") || "")) return no("Непознат адрес");
  if (req.nextUrl.pathname.startsWith("/api/") && !["GET", "HEAD"].includes(req.method)) {
    const o = req.headers.get("origin");
    if (o && !LOCAL.test(o.replace(/^https?:\/\//, ""))) return no("Чужда страница");
    if (req.headers.get("sec-fetch-site") === "cross-site") return no("Чужда страница");
    if (req.method === "POST" && !(req.headers.get("content-type") || "").startsWith("application/json")) return no("Очаквам JSON");
  }
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
