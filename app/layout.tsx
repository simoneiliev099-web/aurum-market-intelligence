import type { Metadata } from "next";
import { headers } from "next/headers";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import LangProvider, { LangToggle } from "@/components/Lang";
import { translator } from "@/lib/i18n";
import { langOf } from "@/lib/i18n/server";
import ModeToggle from "@/components/ModeToggle";
import SearchBar from "@/components/SearchBar";

const serif = Cormorant_Garamond({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600", "700"], variable: "--font-serif" });
const sans = Manrope({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });

export async function generateMetadata(): Promise<Metadata> {
  const tr = translator(await langOf(await headers()));
  return { title: tr("AURUM · Пазарен интелект"), description: tr("AI анализ на акции, крипто и Forex") };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await langOf(await headers()), tr = translator(lang);
  return (
    <html lang={lang} className={`${serif.variable} ${sans.variable}`}>
      <body>
        <LangProvider lang={lang}>
        <header className="header">
          <div className="header-inner">
            <Link href="/" className="logo">
              <div className="logo-mark">A</div>
              <div>
                <div className="logo-word gold-text">AURUM</div>
                <div className="logo-sub">Market Intelligence</div>
              </div>
            </Link>
            <nav className="nav">
              <Link href="/">{tr("Днес")}</Link>
              <Link href="/portfolio">{tr("Моите")}</Link>
              <Link href="/strategy">{tr("Стратегия")}</Link>
              <Link href="/paper">{tr("Сметка")}</Link>
              <Link href="/journal">{tr("Дневник")}</Link>
              <Link href="/settings">{tr("Настройки")}</Link>
            </nav>
            <SearchBar />
            <div className="switches"><ModeToggle /><LangToggle /></div>
          </div>
        </header>
        {children}
        </LangProvider>
      </body>
    </html>
  );
}
