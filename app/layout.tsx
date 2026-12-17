import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import ModeToggle from "@/components/ModeToggle";
import SearchBar from "@/components/SearchBar";

const serif = Cormorant_Garamond({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600", "700"], variable: "--font-serif" });
const sans = Manrope({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "AURUM · Пазарен интелект",
  description: "AI анализ на акции, крипто и Forex",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bg" className={`${serif.variable} ${sans.variable}`}>
      <body>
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
              <Link href="/">Днес</Link>
              <Link href="/portfolio">Моите</Link>
              <Link href="/strategy">Стратегия</Link>
              <Link href="/journal">Дневник</Link>
              <Link href="/settings">Настройки</Link>
            </nav>
            <SearchBar />
            <ModeToggle />
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
