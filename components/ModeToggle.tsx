"use client";
import { useTr } from "@/components/Lang";
import { useEffect, useState } from "react";

/** Начинаещ: само най-важното. Експерт: показва и всички таблици (класът е върху <html>). */
export default function ModeToggle() {
  const tr = useTr();
  const [expert, setExpert] = useState(false);
  useEffect(() => {
    let on = false;
    try { on = localStorage.getItem("aurum-mode") === "expert"; } catch {}
    setExpert(on);
    document.documentElement.classList.toggle("expert", on);
  }, []);
  const set = (on: boolean) => {
    setExpert(on);
    document.documentElement.classList.toggle("expert", on);
    try { localStorage.setItem("aurum-mode", on ? "expert" : "simple"); } catch {}
  };
  return (
    <div className="tabs mode" role="group" aria-label={tr("Ниво на детайли")}>
      <button className={expert ? "" : "on"} aria-pressed={!expert} onClick={() => set(false)}>{tr("Начинаещ")}</button>
      <button className={expert ? "on" : ""} aria-pressed={expert} onClick={() => set(true)}>{tr("Експерт")}</button>
    </div>
  );
}
