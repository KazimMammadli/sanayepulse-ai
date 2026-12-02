"use client";
import { useEffect, useState } from "react";
import { getEvents } from "@/lib/api";
import type { EventRow } from "@/lib/types";

export const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const pct = (v: number) => `${(v * 100).toFixed(v < 0.995 ? 1 : 0)}%`;

// AI prose for managers: drop event ids (with their brackets) and English KPI words.
export const clean = (t: string) => t
  .replace(/(^|[.!?]\s+)EVT-\d+\s+(?:ilə\s+)?(\S)/g, (_, p, c) => p + c.toLocaleUpperCase("az"))
  .replace(/\s*[(\[]\s*(?:EVT-\d+\s*[,;и]?\s*)+[)\]]/g, "")
  .replace(/\s*\bEVT-\d+\b/g, "")
  .replace(/(^|[.!?]\s+)find_recurring_signals/gi, "$1Təkrar problem axtarışı").replace(/find_recurring_signals/gi, "təkrar problem axtarışı")
  .replace(/\bAvailability\b/g, "Mövcudluq").replace(/\bPerformance\b/g, "Performans").replace(/\bQuality\b/g, "Keyfiyyət").replace(/\bunplanned\b/gi, "plansız")
  .replace(/\s+([,.;:])/g, "$1").replace(/ {2,}/g, " ").trim();

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-[10px] border border-line-2 bg-paper px-4 py-3 text-[15px] text-fg">
      <span className="mr-2 label mr-2 !text-bad">Xəta</span>{children}
    </div>
  );
}

const MON = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avq", "sen", "okt", "noy", "dek"];
export const shortDate = (d: string) => (d ? `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]}` : "");

export function Title({ children, right, nowrap }: { children: React.ReactNode; right?: React.ReactNode; nowrap?: boolean }) {
  return (
    <div className="mb-4 flex min-h-9 items-center justify-between gap-3">
      <h2 className={`disp text-xl font-semibold ${nowrap ? "whitespace-nowrap" : ""}`}>{children}</h2>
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
    <ul className="mt-3 space-y-1.5">
      {ids.map((id) => {
        const e = rows?.find((r) => r.id === id);
        const main = e && (!empty(e.note_az) ? e.note_az : e.note);
        const orig = e && !empty(e.note) && e.note !== main ? e.note : "";
        return (
          <li key={id} title={id} className="rounded-[10px] border border-line bg-ink/5 px-3 py-2 text-[13px]">
            <span className="label !text-[11px]">Jurnal qeydi</span>
            {e && !empty(e.location) && <span className="ml-2 font-medium">{e.location}</span>}
            {e && <span className="ml-2 text-dim">{Math.round(e.minutes)} dəq</span>}
            {main && <span className="ml-2">{main}</span>}
            {orig && <div className="mt-0.5 text-[12px] text-dim">Orijinal: {orig}</div>}
          </li>
        );
      })}
    </ul>
  );
}
