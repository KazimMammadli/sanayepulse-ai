"use client";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Day, Onset } from "@/lib/types";
import Calendar from "./Calendar";
import { Title } from "./ui";

type P = { cx?: number; cy?: number; payload?: Day & { onset?: string } };

export default function OeeChart({ days, onsets, selected, onPick }: { days: Day[]; onsets: Onset[]; selected: string; onPick: (d: string) => void }) {
  const onsetBy = Object.fromEntries(onsets.map((o) => [o.date, o.location]));
  const data = days.map((d) => ({ ...d, onset: onsetBy[d.date] }));
  const Dot = ({ cx, cy, payload }: P) => {
    if (cx == null || cy == null || !payload) return <g />;
    const sel = payload.date === selected;
    const ring = sel ? <circle cx={cx} cy={cy} r={11} fill="none" stroke="var(--lime-2)" strokeWidth={3} pointerEvents="none" /> : null;
    const hit = <circle cx={cx} cy={cy} r={10} fill="transparent" style={{ cursor: "pointer" }} onClick={() => onPick(payload.date)} />;
    if (payload.onset) return <g>{hit}<path d={`M${cx} ${cy - 7}L${cx + 7} ${cy}L${cx} ${cy + 7}L${cx - 7} ${cy}Z`} style={{ fill: "var(--warn)", stroke: sel ? "var(--text)" : "var(--card)", strokeWidth: 1.5 }} pointerEvents="none" />{ring}</g>;
    if (payload.red) return <g>{hit}<circle cx={cx} cy={cy} r={sel ? 6 : 5} style={{ fill: "var(--crit)", stroke: sel ? "var(--text)" : "var(--card)", strokeWidth: 1.5 }} pointerEvents="none" />{ring}</g>;
    return <g>{hit}<circle cx={cx} cy={cy} r={sel ? 5 : 2} style={{ fill: "var(--data)", fillOpacity: sel ? 1 : 0.7 }} pointerEvents="none" />{ring}</g>;
  };
  return (
    <section className="card p-6">
      <Title right={
        <div className="flex items-center gap-4 text-[13px] text-dim">
          <span className="hidden sm:inline"><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-bad" />Qırmızı gün</span>
          <span className="hidden sm:inline"><i className="mr-1.5 inline-block h-2 w-2 rotate-45 bg-warn" />Diqqət siqnalı</span>
          <Calendar days={days} onsets={onsets} selected={selected} onPick={onPick} />
        </div>}>OEE dinamikası</Title>
      <div className="h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
            <CartesianGrid stroke="var(--sage)" strokeOpacity={0.25} vertical={false} />
            <XAxis dataKey="date" tick={{ fill: "var(--text-2)", fontSize: 12 }} tickFormatter={(d: string) => d.slice(5)} minTickGap={28} stroke="var(--line)" />
            <YAxis domain={[0, 1]} tick={{ fill: "var(--text-2)", fontSize: 12 }} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} stroke="var(--line)" />
            <Tooltip cursor={{ stroke: "var(--ink)", strokeOpacity: 0.3 }} content={({ payload }) => {
              const d = payload?.[0]?.payload as (Day & { onset?: string }) | undefined;
              if (!d) return null;
              return (
                <div className="num rounded-[10px] border border-line bg-paper px-3 py-2 text-[13px]">
                  <div className="text-dim">{d.date}</div>
                  <div className="text-base text-fg">OEE {(d.OEE * 100).toFixed(1)}%</div>
                  {d.onset && <div className="text-warn">Diqqət siqnalı: {d.onset}</div>}
                  {d.red && <div className="text-bad">Qırmızı gün</div>}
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
