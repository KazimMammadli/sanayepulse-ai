"use client";
import { useEffect, useState } from "react";
import type { Overview } from "@/lib/types";

export default function Header({ ov, selected, onPick }: { ov: Overview | null; selected: string; onPick: (d: string) => void }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const toggle = () => {
    const t = dark ? "light" : "dark";
    document.documentElement.dataset.theme = t; setDark(!dark);
    try { localStorage.setItem("theme", t); } catch { /* ignore */ }
  };
  const reds = ov ? [...ov.red_days].sort().slice(-4).reverse() : [];
  const onsets = ov ? [...ov.onsets].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const chip = (d: string, cls: string, label: string) => (
    <button key={label + d} onClick={() => onPick(d)} aria-pressed={selected === d}
      className={`num whitespace-nowrap rounded border px-2.5 py-1 text-xs transition-colors hover:bg-bg ${cls} ${selected === d ? "ring-1 ring-current" : ""}`}>
      {label}
    </button>
  );
  return (
    <header className="mb-6">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
        <h1 className="text-3xl font-bold tracking-tight">
          SənayePulse AI
        </h1>
        <p className="hidden flex-1 text-sm text-dim md:block">Kərpic istehsal xətti: OEE niyə düşdü?</p>
        <button onClick={toggle} className="rounded border border-line bg-card px-3 py-1.5 text-sm hover:border-accent" aria-label="Tema dəyiş">
          {dark ? "Açıq tema" : "Tünd tema"}
        </button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-2 text-sm font-medium text-dim">Aktiv xəbərdarlıqlar</span>
        {!ov && <span className="text-xs text-dim">Yüklənir…</span>}
        {reds.map((d) => chip(d, "border-bad text-bad", `Qırmızı gün ${d}`))}
        {onsets.slice(0, 5).map((o) => chip(o.date, "border-warn text-warn", `Erkən siqnal ${o.location} ${o.date}`))}
      </div>
    </header>
  );
}
