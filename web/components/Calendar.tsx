"use client";
import { useEffect, useState } from "react";
import type { Day, Onset } from "@/lib/types";

const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "İyun", "İyul", "Avqust", "Sentyabr", "Oktyabr", "Noyabr", "Dekabr"];
const WD = ["B.e.", "Ç.a.", "Çər.", "C.a.", "Cümə", "Şən.", "Baz."];

export default function Calendar({ days, onsets, selected, onPick }: { days: Day[]; onsets: Onset[]; selected: string; onPick: (d: string) => void }) {
  const [open, setOpen] = useState(false);
  const [ym, setYm] = useState(() => (selected || days.at(-1)?.date || "2025-01-01").slice(0, 7));
  useEffect(() => { if (selected) setYm(selected.slice(0, 7)); }, [selected]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const by = new Map(days.map((d) => [d.date, d]));
  const sig = new Set(onsets.map((o) => o.date));
  const [y, m] = ym.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const first = days[0]?.date.slice(0, 7), last = days.at(-1)?.date.slice(0, 7);
  const shift = (k: number) => { const d = new Date(Date.UTC(y, m - 1 + k, 1)); setYm(d.toISOString().slice(0, 7)); };
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} aria-label="Təqvim" aria-expanded={open} title="Təqvim"
        className="grid h-9 w-9 place-items-center rounded-full border border-line-2 hover:bg-lime">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
      </button>
      {open && <>
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
        <div role="dialog" aria-label="Gün seçimi" className="absolute right-0 top-11 z-50 w-[300px] rounded-[18px] border border-line-2 bg-paper p-4 shadow-[0_28px_56px_-20px_rgba(12,12,13,.5)]">
          <div className="mb-3 flex items-center justify-between">
            <button onClick={() => shift(-1)} disabled={ym <= (first ?? ym)} aria-label="Əvvəlki ay" className="h-8 w-8 rounded-full hover:bg-lime disabled:opacity-30">‹</button>
            <b className="disp text-lg font-semibold">{MONTHS[m - 1]} {y}</b>
            <button onClick={() => shift(1)} disabled={ym >= (last ?? ym)} aria-label="Növbəti ay" className="h-8 w-8 rounded-full hover:bg-lime disabled:opacity-30">›</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WD.map((w) => <span key={w} className="label !text-[10px] !tracking-normal">{w}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={"e" + i} />)}
            {Array.from({ length: n }, (_, i) => {
              const date = `${ym}-${String(i + 1).padStart(2, "0")}`;
              const d = by.get(date);
              if (!d) return <span key={date} className="py-1.5 text-[13px] text-dim/40">{i + 1}</span>;
              const cls = d.red ? "bg-bad/15 text-bad font-semibold" : sig.has(date) ? "bg-warn/20 font-semibold" : "hover:bg-ink/10";
              return <button key={date} onClick={() => { onPick(date); setOpen(false); }} aria-pressed={selected === date}
                className={`num relative rounded-full py-1.5 text-[13px] ${cls} ${selected === date ? "!bg-lime ring-2 ring-ink" : ""}`}>{i + 1}{sig.has(date) && <i className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rotate-45 bg-warn" />}</button>;
            })}
          </div>
          <div className="mt-3 flex gap-4 text-[12px] text-dim"><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-bad" />Qırmızı gün</span><span><i className="mr-1.5 inline-block h-2 w-2 rotate-45 bg-warn" />Diqqət siqnalı</span></div>
        </div>
      </>}
    </div>
  );
}
