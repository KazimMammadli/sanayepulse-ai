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
  const [more, setMore] = useState(false);
  const lead = (d: string) => (ov?.days.find((x) => x.date === d)?.lead ? 1 : 0);
  const reds = ov ? [...ov.red_days].sort((a, b) => lead(b) - lead(a) || b.localeCompare(a)) : [];
  const onsets = ov ? [...ov.onsets].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const all = [
    ...reds.map((d) => chip(d, "border-bad text-bad", `Qırmızı gün ${d.slice(5)}`)),
    ...onsets.map((o) => chip(o.date, "border-warn text-warn", `Erkən siqnal ${o.location} ${o.date.slice(5)}`)),
  ];
  const shown = more ? all : all.slice(0, 6);
  function chip(d: string, cls: string, label: string) { return (
    <button key={label + d} onClick={() => onPick(d)} aria-pressed={selected === d}
      className={`num whitespace-nowrap rounded border px-2.5 py-1 text-xs transition-colors hover:bg-bg ${cls} ${selected === d ? "ring-1 ring-current" : ""}`}>
      {label}
    </button>
  ); }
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
        {shown}
        {all.length > 6 && (
          <button onClick={() => setMore(!more)} className="num rounded border border-line px-2.5 py-1 text-xs text-dim hover:bg-bg">
            {more ? "gizlət" : `+${all.length - 6}`}
          </button>
        )}
      </div>
    </header>
  );
}
