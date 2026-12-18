import "server-only";
import { randomBytes, scryptSync } from "node:crypto";
import { networkInterfaces } from "node:os";
import type { Lang } from "./i18n";
import { readStore, writeStore } from "./store";

/** Пази се само на този компютър, в data/settings.json. Тайните никога не се връщат към браузъра. */
export interface Settings {
  account: number; currency: "EUR" | "USD"; risk: number; windows: boolean; lang: Lang | null;
  telegram: { token: string; chatId: string; on: boolean };
  phone: { on: boolean; salt: string; hash: string; secret: string };
  /** Имейл за връзка, който SEC иска от всяка програма, която тегли данни от сайта им. Отива само към SEC. */
  sec: string;
}
const BASE: Settings = {
  account: 1000, currency: "EUR", risk: 1, windows: true, lang: null,
  telegram: { token: "", chatId: "", on: false }, phone: { on: false, salt: "", hash: "", secret: "" }, sec: "",
};
export const PHONE_PORT = 3001;

export async function getSettings(): Promise<Settings> {
  const s = (await readStore<Partial<Settings>>("settings.json")) || {};
  return { ...BASE, ...s, telegram: { ...BASE.telegram, ...s.telegram }, phone: { ...BASE.phone, ...s.phone } };
}

export async function publicSettings() {
  const s = await getSettings();
  const ips = Object.entries(networkInterfaces()).flatMap(([name, l]) => (l || []).filter((x) => x.family === "IPv4" && !x.internal && !/^169\.254/.test(x.address)).map((x) => ({ name, ip: x.address })))
    .filter((x) => !/vEthernet|WSL|Docker|VirtualBox|VMware|Hyper-V/i.test(x.name));
  return {
    account: s.account, currency: s.currency, risk: s.risk, windows: s.windows,
    telegram: { ready: !!s.telegram.token && !!s.telegram.chatId, hasToken: !!s.telegram.token, on: s.telegram.on },
    sec: s.sec.replace(/^(.).*(@.*)$/, "$1•••$2"),
    phone: { on: s.phone.on, hasPassword: !!s.phone.hash, urls: ips.map((x) => ({ name: x.name, url: `http://${x.ip}:${PHONE_PORT}` })) },
  };
}
export type PublicSettings = Awaited<ReturnType<typeof publicSettings>>;

/** Връща текст на грешка или null. */
export async function updateSettings(b: Record<string, unknown>): Promise<string | null> {
  const s = await getSettings();
  if (b.account !== undefined) { const v = Number(b.account); if (!(v > 0 && v < 1e9)) return "Сумата трябва да е по-голяма от 0."; s.account = v; }
  if (b.risk !== undefined) { const v = Number(b.risk); if (!(v > 0 && v <= 10)) return "Рискът трябва да е между 0 и 10%."; s.risk = v; }
  if (b.currency === "EUR" || b.currency === "USD") s.currency = b.currency;
  if (b.lang === "bg" || b.lang === "en") s.lang = b.lang;
  if (typeof b.windows === "boolean") s.windows = b.windows;
  if (typeof b.token === "string") {
    const t = b.token.trim();
    if (t && !/^\d{5,}:[\w-]{30,}$/.test(t)) return "Това не прилича на ключ от BotFather. Копирай го целия.";
    s.telegram = { token: t, chatId: "", on: false };
  }
  if (typeof b.telegram === "boolean") { if (b.telegram && !s.telegram.chatId) return "Първо свържи бота."; s.telegram.on = b.telegram; }
  if (typeof b.password === "string") {
    if (b.password.length < 10) return "Паролата трябва да е поне 10 знака.";
    const salt = randomBytes(16).toString("hex");
    // нов таен ключ: всички вече влезли телефони излизат
    s.phone = { ...s.phone, salt, hash: scryptSync(b.password, salt, 64).toString("hex"), secret: randomBytes(32).toString("hex") };
  }
  if (typeof b.sec === "string") {
    const v = b.sec.trim();
    if (v && !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(v)) return "Това не прилича на имейл.";
    s.sec = v;
  }
  if (typeof b.phone === "boolean") { if (b.phone && !s.phone.hash) return "Първо сложи парола."; s.phone.on = b.phone; }
  await writeStore("settings.json", s);
  return null;
}

export async function saveChat(chatId: string) {
  const s = await getSettings();
  s.telegram = { ...s.telegram, chatId, on: true };
  await writeStore("settings.json", s);
}
