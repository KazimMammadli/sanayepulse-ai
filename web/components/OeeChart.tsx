"use client";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Day, Onset } from "@/lib/types";
import Calendar from "./Calendar";
import { shortDate, Title } from "./ui";

type P = { cx?: number; cy?: number; payload?: Day & { onset?: string; good?: boolean } };

export default function OeeChart({ days, onsets, selected, onPick }: { days: Day[]; onsets: Onset[]; selected: string; onPick: (d: string) => void }) {
  const onsetBy: Record<string, string> = {};
  for (const o of onsets) onsetBy[o.date] = onsetBy[o.date] ? `${onsetBy[o.date]}, ${o.location}` : o.location; // several places can signal on one day
  // good day = OEE at or above BOTH its 10-day normal and the whole-period median (a bad streak drags the 10-day median down)
  const sorted = days.map((d) => d.OEE).sort((x, y) => x - y);
  const overall = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const data = days.map((d) => ({ ...d, onset: onsetBy[d.date], good: !d.red && !!d.normal && d.OEE >= Math.max(d.normal.OEE, overall) }));
  const Dot = ({ cx, cy, payload }: P) => {
    if (cx == null || cy == null || !payload) return <g />;
    const sel = payload.date === selected;
    const ring = sel ? <circle cx={cx} cy={cy} r={11} fill="none" stroke="var(--lime-2)" strokeWidth={3} pointerEvents="none" /> : null;
    const hit = <circle cx={cx} cy={cy} r={10} fill="transparent" style={{ cursor: "pointer" }} onClick={() => onPick(payload.date)} />;
    const r = payload.onset ? 9 : 7; // a red day that also has a signal: red dot inside the amber diamond
    const edge = { stroke: sel ? "var(--text)" : "var(--card)", strokeWidth: 1.5 };
    return <g>{hit}
      {payload.onset && <path d={`M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`} style={{ fill: "var(--warn)", ...edge }} pointerEvents="none" />}
      {payload.red ? <circle cx={cx} cy={cy} r={payload.onset ? 4 : sel ? 6 : 5} style={{ fill: "var(--crit)", ...(payload.onset ? { stroke: "var(--card)", strokeWidth: 1 } : edge) }} pointerEvents="none" />
        : !payload.onset && <circle cx={cx} cy={cy} r={sel ? 6 : payload.good ? 4.5 : 2} style={payload.good ? { fill: "var(--run)", stroke: "var(--card)", strokeWidth: 1 } : { fill: "var(--data)", fillOpacity: sel ? 1 : 0.7 }} pointerEvents="none" />}
      {ring}</g>;
  };
  return (
    <section className="card p-6">
      <Title right={
        <div className="flex items-center gap-4 text-[13px] text-dim">
          <span className="hidden sm:inline"><i className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: "var(--run)" }} />Yaxşı gün</span>
          <span className="hidden sm:inline"><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-bad" />Qırmızı gün</span>
          <span className="hidden sm:inline"><i className="mr-1.5 inline-block h-2 w-2 rotate-45 bg-warn" />Diqqət siqnalı</span>
          <Calendar days={days} onsets={onsets} selected={selected} onPick={onPick} />
        </div>}>OEE dinamikası</Title>
      <div className="h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
            <CartesianGrid stroke="var(--sage)" strokeOpacity={0.25} vertical={false} />
            <XAxis dataKey="date" tick={{ fill: "var(--text-2)", fontSize: 12 }} tickFormatter={shortDate} minTickGap={28} stroke="var(--line)" />
            <YAxis domain={[0, 1]} tick={{ fill: "var(--text-2)", fontSize: 12 }} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} stroke="var(--line)" />
            <Tooltip cursor={{ stroke: "var(--ink)", strokeOpacity: 0.3 }} content={({ payload }) => {
              const d = payload?.[0]?.payload as (Day & { onset?: string; good?: boolean }) | undefined;
              if (!d) return null;
              return (
                <div className="num rounded-[10px] border border-line bg-paper px-3 py-2 text-[13px]">
                  <div className="text-dim">{shortDate(d.date)}</div>
                  <div className="text-base text-fg">OEE {(d.OEE * 100).toFixed(1)}%</div>
                  {d.onset && <div className="text-warn">Diqqət siqnalı: {d.onset}</div>}
                  {d.red && <div className="text-bad">Qırmızı gün</div>}
                  {d.good && <div style={{ color: "var(--run)" }}>Yaxşı gün · zavod üzrə normal {(overall * 100).toFixed(1)}%</div>}
                </div>
              );
            }} />
            {selected && <ReferenceLine x={selected} stroke="var(--lime-2)" strokeWidth={2} strokeDasharray="3 3" />}
            <Line type="monotone" dataKey="OEE" stroke="var(--ink-2)" strokeWidth={1.75} dot={Dot} activeDot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[13px] text-dim">Günü seçmək üçün nöqtəyə klikləyin.</p>
    </section>
  );
}
