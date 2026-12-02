"use client";
import { useEffect, useState } from "react";
import { getEvents } from "@/lib/api";
import type { EventRow } from "@/lib/types";

export const pct = (v: number) => `${(v * 100).toFixed(v < 0.995 ? 1 : 0)}%`;

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-[10px] border border-line-2 bg-paper px-4 py-3 text-[15px] text-fg">
      <span className="mr-2 label mr-2 !text-bad">Xəta</span>{children}
    </div>
  );
}

export function Title({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex min-h-9 items-center justify-between gap-3">
      <h2 className="disp text-xl font-semibold">{children}</h2>
      {right}
    </div>
  );
}

const empty = (s?: string) => !s || ["-", "nan", "none"].includes(s.trim().toLowerCase());

// Evidence rows: id · location · minutes · 🇬🇷 original → 🇦🇿 note_az (original only if no translation)
export function Evidence({ ids }: { ids: string[] }) {
  const [rows, setRows] = useState<EventRow[] | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    getEvents(ids).then((r) => live && setRows(r)).catch(() => live && setRows([]));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!ids.length) return null;
  return (
    <ul className="mt-2 space-y-1.5">
      {ids.map((id) => {
        const e = rows?.find((r) => r.id === id);
        const showAz = e && !empty(e.note_az) && e.note_az !== e.note;
        return (
          <li key={id} className="num flex flex-wrap items-baseline gap-x-2 rounded-[10px] border border-line bg-ink/5 px-2.5 py-1.5 text-[13px] text-dim">
            <span className="text-data">{id}</span>
            {e && !empty(e.location) && <span>· {e.location}</span>}
            {e && <span>· {e.minutes} dəq</span>}
            {e && !empty(e.note) && (
              <span className="font-sans text-fg">
                {showAz ? <>· <span className="text-dim">Orijinal:</span> {e.note} <span className="text-dim">· AZ:</span> {e.note_az}</> : <>· <span className="text-dim">AZ:</span> {e.note_az && !empty(e.note_az) ? e.note_az : e.note}</>}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
