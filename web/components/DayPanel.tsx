"use client";
import type { Day } from "@/lib/types";
import { pct, Title } from "./ui";

const KEYS = ["OEE", "Availability", "Performance", "Quality"] as const;

export default function DayPanel({ day, days, running, onRun }: { day?: Day; days: Day[]; running: boolean; onRun: () => void }) {
  if (!day) return <section className="card p-5 text-sm text-dim">Qrafikdən gün seçin.</section>;
  const ok = days.filter((d) => !d.red);
  const avg = (f: (d: Day) => number) => ok.reduce((s, d) => s + f(d), 0) / (ok.length || 1);
  const tiles = [
    ...KEYS.map((k) => ({ label: k, v: day[k], base: avg((d) => d[k]), fmt: pct, rel: false })),
    { label: "İtirilmiş kərpic", v: day.lost_bricks, base: avg((d) => d.lost_bricks), fmt: (n: number) => Math.round(n).toLocaleString("az"), rel: true },
  ];
  return (
    <section className="card p-5">
      <Title right={
        <button onClick={onRun} disabled={running} className="rounded bg-accent px-5 py-2 text-sm font-semibold text-black transition hover:brightness-110 disabled:opacity-50">
          {running ? "Araşdırılır…" : "Araşdır"}
        </button>}>
        Seçilmiş gün: <span className="num">{day.date}</span>
        {day.red && <span className="ml-2 rounded bg-bad/20 px-2 py-0.5 text-xs text-red-300">qırmızı gün</span>}
      </Title>
      {day.lead && (
        <div className="mb-4 rounded border border-warn/40 bg-warn/10 px-4 py-2.5 text-sm text-amber-200">
          ⏱ Sistem bunu {day.lead.days} gün əvvəl görmüşdü ({day.lead.location}, {day.lead.date})
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {tiles.map((t) => {
          const diff = t.rel ? (t.v - t.base) / (t.base || 1) * 100 : (t.v - t.base) * 100;
          const worse = t.rel ? diff > 0 : diff < 0;
          return (
            <div key={t.label} className="rounded border border-line bg-black/30 p-3">
              <div className="text-xs text-dim">{t.label}</div>
              <div className="num mt-1 text-2xl font-medium">{t.fmt(t.v)}</div>
              <div className={`num mt-1 text-xs ${worse ? "text-bad" : "text-accent"}`}>
                {diff > 0 ? "+" : ""}{diff.toFixed(1)}{t.rel ? "%" : " p.p."} <span className="text-dim">bazaya nisbətən</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
