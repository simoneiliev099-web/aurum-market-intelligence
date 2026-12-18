import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { getSettings } from "./settings";

/**
 * Безплатни данни от SEC (американския регулатор). SEC иска имейл за връзка в User-Agent и най-много 10 заявки в секунда.
 * Без имейл в Настройки не теглим нищо. Всичко се пази в data/sec, за да не теглим едно и също два пъти.
 */
export const SEC_DIR = path.join(process.cwd(), "data", "sec");
export class NoSecContact extends Error { constructor() { super("Няма имейл за SEC. Сложи го в Настройки."); } }

let last = 0;
const gap = 125; // 8 заявки в секунда, под границата на SEC
async function turn() {
  const wait = last + gap - Date.now();
  last = Math.max(Date.now(), last + gap);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

export async function secContact(): Promise<string> {
  const s = await getSettings();
  if (!s.sec) throw new NoSecContact();
  return s.sec;
}

/** Една заявка към SEC. Повтаря при 429/5xx, с все по-дълго чакане. */
export async function secFetch(url: string, timeoutMs = 60_000): Promise<Buffer> {
  const ua = `AURUM market research ${await secContact()}`;
  for (let t = 0; ; t++) {
    await turn();
    const r = await fetch(url, { headers: { "User-Agent": ua, "Accept-Encoding": "gzip, deflate" }, signal: AbortSignal.timeout(timeoutMs) }).catch((e) => e as Error);
    if (!(r instanceof Error) && r.ok) return Buffer.from(await r.arrayBuffer());
    const status = r instanceof Error ? 0 : r.status;
    if (status === 404 || t >= 4) throw new Error(`SEC ${status || (r as Error).message}: ${url}`);
    await new Promise((res) => setTimeout(res, 2000 * 2 ** t));
  }
}

/** Пази отговора в data/sec/<name>. maxAgeMs = 0: пази завинаги. */
export async function secCached(name: string, url: string, maxAgeMs: number): Promise<Buffer> {
  const f = path.join(SEC_DIR, name);
  const st = await fs.stat(f).catch(() => null);
  if (st && (maxAgeMs === 0 || Date.now() - st.mtimeMs < maxAgeMs)) return fs.readFile(f);
  try {
    const b = await secFetch(url);
    await fs.mkdir(path.dirname(f), { recursive: true });
    await fs.writeFile(f + ".tmp", b);
    await fs.rename(f + ".tmp", f);
    return b;
  } catch (e) {
    if (st && !(e instanceof NoSecContact)) return fs.readFile(f); // старо копие е по-добре от нищо
    throw e;
  }
}

/** Символ (AAPL) → CIK, номера на фирмата в SEC. Само фирми, които днес са на борсата. */
export async function cikMap(): Promise<Map<string, number>> {
  const raw = JSON.parse((await secCached("tickers.json", "https://www.sec.gov/files/company_tickers.json", 7 * 864e5)).toString("utf8"));
  const m = new Map<string, number>();
  for (const v of Object.values(raw) as { cik_str: number; ticker: string }[]) if (!m.has(v.ticker)) m.set(v.ticker.replace(/\./g, "-"), v.cik_str);
  return m;
}

export interface Earnings { accepted: string; filed: string }
/**
 * Датите на отчетите за печалба: формуляр 8-K с точка 2.02 („резултати от дейността“).
 * accepted е часът, в който SEC го е приела, по нюйоркско време (SEC го пише с „Z“, но часът е нюйоркски).
 */
export async function earningsDates(cik: number, maxAgeMs = 864e5): Promise<Earnings[]> {
  const id = String(cik).padStart(10, "0");
  const main = JSON.parse((await secCached(`sub/CIK${id}.json`, `https://data.sec.gov/submissions/CIK${id}.json`, maxAgeMs)).toString("utf8"));
  const parts = [main.filings.recent];
  for (const f of main.filings.files || []) parts.push(JSON.parse((await secCached(`sub/${f.name}`, `https://data.sec.gov/submissions/${f.name}`, 0)).toString("utf8")));
  const out: Earnings[] = [];
  for (const p of parts)
    for (let i = 0; i < p.form.length; i++)
      if (p.form[i] === "8-K" && /(^|,)2\.02(,|$)/.test(p.items[i] || ""))
        out.push({ accepted: String(p.acceptanceDateTime[i]).slice(0, 19), filed: p.filingDate[i] });
  return out.sort((a, b) => a.accepted.localeCompare(b.accepted));
}

/**
 * Ден на реакцията (номер на ден от 1970) на отчет, приет в accepted (нюйоркско време).
 * Преди 9:30 → същия ден. След това → първият следващ ден, защото пазарът не е имал целия ден да реагира.
 */
export function reactionDay(accepted: string, tradingDays: number[]): number | null {
  const d = Math.floor(Date.parse(accepted.slice(0, 10) + "T00:00:00Z") / 864e5), hm = Number(accepted.slice(11, 13)) * 60 + Number(accepted.slice(14, 16));
  const from = hm < 9 * 60 + 30 ? d : d + 1;
  return tradingDays.find((x) => x >= from) ?? null;
}
