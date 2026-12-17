import { en } from "./en";

export type Lang = "bg" | "en";
/** tr("Днес") for fixed text, tr`преди ${n} дни` for text with values. Unknown text comes back unchanged. */
export interface Tr { (text: string): string; (parts: TemplateStringsArray, ...values: unknown[]): string }
export const LANG_COOKIE = "aurum-lang";

export function translator(lang: Lang): Tr {
  const d: Record<string, string> = lang === "en" ? en : {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(d, k);
  return (text: string | TemplateStringsArray, ...values: unknown[]) => {
    if (typeof text === "string") return has(text) ? d[text] : text;
    const key = text.reduce((a, p, i) => `${a}{${i - 1}}${p}`);
    return (has(key) ? d[key] : key).replace(/\{(\d+)\}/g, (_, i) => String(values[+i]));
  };
}

/** The visitor's own choice first, then the one saved on this PC, then the browser's language. */
export function chooseLang(cookie: string | null | undefined, saved: Lang | null, accept: string | null): Lang {
  const c = new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=(bg|en)`).exec(cookie || "")?.[1] as Lang | undefined;
  return c || saved || (/\bbg\b/i.test(accept || "") ? "bg" : "en");
}
