"use client";
import { useEffect, useState } from "react";
import type { Day } from "@/lib/types";
import { pct, pp, shortDate, Title } from "./ui";

const KEYS = ["OEE", "Availability", "Performance", "Quality"] as const;
const NAME = { OEE: "Ümumi səmərəlilik (OEE)", Availability: "Mövcudluq", Performance: "Performans", Quality: "Keyfiyyət" };

export default function DayPanel({ day, running, onRun }: { day?: Day; running: boolean; onRun: () => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!day) return <section className="card p-6 text-[15px] text-dim">Qrafikdən gün seçin.</section>;
  const n = day.normal; // "normal" = median of the previous 10 days, computed once by the API (the brief uses the same numbers)
  const tiles = [
    ...KEYS.map((k) => ({ label: NAME[k], v: day[k], base: n?.[k], fmt: pct, rel: false })),
    { label: "Potensial itki (kərpic)", v: day.lost_bricks, base: n?.lost_bricks, fmt: (x: number) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " "), rel: true },
  ];
  return (
    <section className="card p-6">
      <Title right={
        <button onClick={onRun} disabled={running || !mounted} className="rounded-full bg-ink px-6 py-2.5 text-[15px] font-semibold text-lime transition hover:bg-ink-2 disabled:opacity-50">
          {running ? <><span className="mr-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-lime border-t-transparent align-[-1px]" />Araşdırılır…</> : "Araşdır"}
        </button>}>
        Seçilmiş gün: <span className="num">{shortDate(day.date)}</span>
        {day.red && <span className="ml-2 label ml-2 rounded-full border border-bad px-2.5 py-0.5 !text-bad">qırmızı gün</span>}
      </Title>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
        {tiles.map((t) => {
          const b = t.base;
          const worse = b != null && (t.rel ? t.v > b : t.v < b);
          return (
            <div key={t.label} className="rounded-[10px] border border-line bg-ink/5 p-4">
              <div className="label min-h-8">{t.label}</div>
              <div className="disp mt-2 text-5xl font-semibold">{t.fmt(t.v)}</div>
              {b != null && <div title="Əvvəlki 10 günün medianı" className={`mt-1 text-[13px] ${worse ? "font-medium text-fg" : "text-dim"}`}>
                normal {t.fmt(b)} · {t.rel ? (t.v > b ? `${(t.v / b).toFixed(1)}× çox` : "normaldan az") : pp(t.v, b)}
              </div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
