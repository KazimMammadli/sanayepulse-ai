"use client";
import { useEffect, useState } from "react";
import type { Day } from "@/lib/types";
import { median, pct, shortDate, Title } from "./ui";

const KEYS = ["OEE", "Availability", "Performance", "Quality"] as const;
const NAME = { OEE: "Ümumi səmərəlilik (OEE)", Availability: "Mövcudluq", Performance: "Performans", Quality: "Keyfiyyət" };

export default function DayPanel({ day, days, running, onRun }: { day?: Day; days: Day[]; running: boolean; onRun: () => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!day) return <section className="card p-6 text-[15px] text-dim">Qrafikdən gün seçin.</section>;
  const prev = days.filter((d) => d.date < day.date).slice(-10); // same "normal" as the brief: median of the previous 10 days
  const avg = (f: (d: Day) => number) => median(prev.map(f));
  const tiles = [
    ...KEYS.map((k) => ({ label: NAME[k], v: day[k], base: avg((d) => d[k]), fmt: pct, rel: false })),
    { label: "Potensial itki (kərpic)", v: day.lost_bricks, base: avg((d) => d.lost_bricks), fmt: (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " "), rel: true },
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
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {tiles.map((t) => {
          const diff = t.rel ? (t.v - t.base) / (t.base || 1) * 100 : (t.v - t.base) * 100;
          const worse = t.rel ? diff > 0 : diff < 0;
          return (
            <div key={t.label} className="rounded-[10px] border border-line bg-ink/5 p-4">
              <div className="label min-h-8">{t.label}</div>
              <div className="disp mt-2 text-5xl font-semibold">{t.fmt(t.v)}</div>
              <div className={`mt-1 text-[13px] ${worse ? "font-medium text-fg" : "text-dim"}`}>
                {t.rel ? `adi gündən ${(t.v / (t.base || 1)).toFixed(1)}× çox` : `adi gündə ${pct(t.base)}`}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
