"use client";
import type { Overview } from "@/lib/types";

export default function Header({ ov, selected, onPick }: { ov: Overview | null; selected: string; onPick: (d: string) => void }) {
  const reds = ov ? [...ov.red_days].sort().slice(-4).reverse() : [];
  const onsets = ov ? [...ov.onsets].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const chip = (d: string, cls: string, label: string) => (
    <button key={label + d} onClick={() => onPick(d)} aria-pressed={selected === d}
      className={`num whitespace-nowrap rounded border px-2.5 py-1 text-xs transition-colors hover:bg-white/5 ${cls} ${selected === d ? "ring-1 ring-current" : ""}`}>
      {label}
    </button>
  );
  return (
    <header className="mb-6">
      <div className="flex items-baseline justify-between gap-4 border-b border-line pb-4">
        <h1 className="text-3xl font-bold tracking-tight">
          <span className="text-accent">●</span> SənayePulse AI
        </h1>
        <p className="hidden text-sm text-dim md:block">Kərpic istehsal xətti: OEE niyə düşdü?</p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-2 text-sm font-medium text-dim">Aktiv xəbərdarlıqlar</span>
        {!ov && <span className="text-xs text-dim">Yüklənir…</span>}
        {reds.map((d) => chip(d, "border-bad/50 text-red-300", `Qırmızı gün ${d}`))}
        {onsets.map((o) => chip(o.date, "border-warn/50 text-amber-300", `Erkən siqnal ${o.location} ${o.date}`))}
      </div>
    </header>
  );
}
