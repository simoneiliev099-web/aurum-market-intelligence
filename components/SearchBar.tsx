"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CLASS_LABEL, AssetClass } from "@/lib/universe";

interface Hit { symbol: string; name: string; cls: AssetClass; exchange: string }

export default function SearchBar({ onPick, placeholder }: { onPick?: (h: { symbol: string; name: string; cls: AssetClass }) => void; placeholder?: string } = {}) {
  const tr = useTr();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!q.trim()) { setHits([]); return; }
    const id = setTimeout(async () => {
      const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.json()).catch(() => ({ results: [] }));
      setHits(r.results); setActive(0); setOpen(true);
    }, 220);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (sym: string) => { setOpen(false); setQ(""); const h = hits.find((x) => x.symbol === sym); if (onPick) { if (h) onPick(h); return; } router.push(`/asset/${encodeURIComponent(sym)}`); };

  return (
    <div className="search" ref={box}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input
        placeholder={placeholder || tr("Търси: Tesla, BTC, EURUSD, злато…")}
        aria-label={tr("Търси актив")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => hits.length && setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter") { e.preventDefault(); if (hits[active]) go(hits[active].symbol); else if (q.trim()) go(q.trim().toUpperCase()); }
        }}
      />
      {open && hits.length > 0 && (
        <div className="search-drop">
          {hits.map((h, i) => (
            <div key={h.symbol} className={`search-item ${i === active ? "active" : ""}`} onMouseDown={() => go(h.symbol)}>
              <span className="sym">{h.symbol}</span>
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr(h.name)}</span>
              <span className="chip">{tr(CLASS_LABEL[h.cls])}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
