import "server-only";
import { getSettings } from "../settings";
import { chooseLang, translator } from ".";

export const langOf = async (h: Headers) => chooseLang(h.get("cookie"), (await getSettings()).lang, h.get("accept-language"));
export const trOf = async (req: Request) => translator(await langOf(req.headers));
