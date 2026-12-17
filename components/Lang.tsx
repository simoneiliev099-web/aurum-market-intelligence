"use client";
import { createContext, useContext, useEffect, useMemo } from "react";
import { Lang, LANG_COOKIE, Tr, translator } from "@/lib/i18n";

const Ctx = createContext<{ lang: Lang; tr: Tr }>({ lang: "bg", tr: translator("bg") });
export const useTr = () => useContext(Ctx).tr;
export const useLang = () => useContext(Ctx).lang;

export default function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, tr: translator(lang) }), [lang]);
  // Windows and Telegram alerts use the same language. A phone may not change settings, so a refusal is fine.
  useEffect(() => {
    try { if (localStorage.getItem("aurum-lang-saved") === lang) return; } catch {}
    fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang }) })
      .then((r) => { if (r.ok) localStorage.setItem("aurum-lang-saved", lang); }).catch(() => {});
  }, [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function LangToggle() {
  const { lang } = useContext(Ctx);
  const set = (l: Lang) => {
    if (l === lang) return;
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  };
  return (
    <div className="tabs lang" role="group" aria-label="Език / Language">
      <button className={lang === "bg" ? "on" : ""} aria-pressed={lang === "bg"} lang="bg" title="Български" onClick={() => set("bg")}>BG</button>
      <button className={lang === "en" ? "on" : ""} aria-pressed={lang === "en"} lang="en" title="English" onClick={() => set("en")}>EN</button>
    </div>
  );
}
