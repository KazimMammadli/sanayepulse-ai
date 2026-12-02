"use client";
import { useState } from "react";
import type { Overview } from "@/lib/types";

export default function Header({ ov, selected, onPick }: { ov: Overview | null; selected: string; onPick: (d: string) => void }) {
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
      className={`num whitespace-nowrap rounded-full border px-3 py-1 text-[13px] transition-colors hover:bg-ink/5 ${cls} ${selected === d ? "!border-ink !bg-lime !text-ink ring-2 ring-lime-2" : ""}`}>
      {label}
    </button>
  ); }
  return (
    <header className="mb-6">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
        <h1 className="disp text-5xl font-semibold">
          SənayePulse AI
        </h1>
        <p className="label hidden flex-1 md:block">Kərpic istehsal xətti: OEE niyə düşdü?</p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-2 label mr-0 text-dim">Aktiv xəbərdarlıqlar</span>
        {!ov && <span className="text-[13px] text-dim">Yüklənir…</span>}
        {shown}
        {all.length > 6 && (
          <button onClick={() => setMore(!more)} className="num rounded-full border border-line px-3 py-1 text-[13px] text-dim hover:bg-ink/5">
            {more ? "gizlət" : `+${all.length - 6}`}
          </button>
        )}
      </div>
    </header>
  );
}
