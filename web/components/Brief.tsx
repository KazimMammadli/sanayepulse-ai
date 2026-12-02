"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getBrief, type Brief as B } from "@/lib/api";
import type { Day } from "@/lib/types";
import { clean, ErrorBox, pct, shortDate, Title } from "./ui";

const ROLE = /^(Mexanik|Elektrik|Texnoloq|Növbə rəisi|Təchizat)\b/;
// API text lines -> labelled rows; the attention-signal line is dropped (it has its own amber block)
function rows(text: string): [string, React.ReactNode, string][] {
  const out: [string, React.ReactNode, string][] = [];
  for (const raw of text.split("\n")) {
    const l = clean(raw.replace(/^\s*[-*•]\s*/, "")).replace(/\s*\|\s*/g, ". ").replace(/p\.p\./g, "faiz bəndi").trim();
    if (!l || /diqqət siqnalı|erkən xəbərdarlıq/i.test(l)) continue;
    if (/^(OEE|Ən zəif|Qırmızı)/.test(l)) {
      const i = out.findIndex((r) => r[0] === "Vəziyyət");
      if (i < 0) out.push(["Vəziyyət", l, l]); else out[i] = ["Vəziyyət", `${out[i][2]} · ${l}`, `${out[i][2]} · ${l}`];
    } else if (/dəq/.test(l)) { const v = l.replace(/^[^:]*:\s*/, ""); out.push(["Əsas problem", v, v]); }
    else if (ROLE.test(l)) { const [role, ...rest] = l.split(":"); out.push(["Tövsiyə", <><b>{role}:</b>{rest.join(":")}</>, l]); }
  }
  return out;
}

const METRICS = [["Keyfiyyət", "Quality"], ["Performans", "Performance"], ["Mövcudluq", "Availability"], ["OEE", "OEE"]] as const;
// components above normal (same "normal" as the tiles) or within 2 p.p. below it; the label follows the printed numbers
function good(days: Day[], asOf?: string): string[] {
  const d = days.find((x) => x.date === asOf);
  if (!d?.normal) return [];
  const n = d.normal;
  return METRICS.map(([name, k]) => ({ name, v: d[k], m: n[k], diff: Math.round(d[k] * 1000) - Math.round(n[k] * 1000) })) // 0.1 p.p. units
    .filter((x) => x.diff >= -20).sort((a, b) => b.diff - a.diff).slice(0, 2)
    .map((x) => `${x.name} ${pct(x.v)} — ${x.diff > 0 ? "normadan yüksək" : "normaya yaxın"} (${pct(x.m)})`);
}

export default function Brief({ asOf, risk, days = [] }: { asOf?: string; risk?: React.ReactNode; days?: Day[] }) {
  const [items, setItems] = useState<B | null>(null);
  const [err, setErr] = useState("");
  const req = useRef(0);
  const load = useCallback(() => {
    if (!asOf) return; // wait for the selected day: no throwaway request on load
    const id = ++req.current;
    setItems(null); setErr("");
    getBrief(asOf).then((b) => id === req.current && setItems(b)).catch((e) => id === req.current && setErr(e.message || "Gündəlik vəziyyət yüklənmədi"));
  }, [asOf]);
  useEffect(load, [load]);
  const ok = good(days, items?.as_of || asOf);
  return (
    <section className="card flex flex-col !p-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-112px)] lg:overflow-y-auto">
      <Title nowrap right={<button onClick={load} className="rounded-full border border-line-2 px-3 py-1 text-[13px] hover:bg-lime">Yenilə</button>}>
        Gündəlik vəziyyət{items?.as_of ? <> · <span className="num whitespace-nowrap">{shortDate(items.as_of)}</span></> : ""}
      </Title>
      <p className="-mt-2 mb-3 text-[13px] text-dim">Zavodun ümumi vəziyyəti</p>
      {risk}
      {err ? <ErrorBox>{err}</ErrorBox> : !items ? <p className="text-[15px] text-dim">Yüklənir…</p> : (
        <div className="space-y-3 text-[14px] leading-normal">
          {items.text ? <dl className="max-w-[70ch] divide-y divide-line">{rows(items.text).flatMap(([k, v, full]) => {
            const r = <div key={k + full} className="py-2.5 first:pt-0 last:pb-0"><dt className="label">{k}</dt><dd className={`mt-1 ${k === "Əsas problem" ? "line-clamp-2" : ""}`} title={k === "Əsas problem" ? full : undefined}>{v}</dd></div>;
            return k !== "Vəziyyət" ? [r] : [r, <div key="good" className="py-2.5"><dt className="label flex items-center gap-1.5"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--run)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 13l4 4L19 7" /></svg>Yaxşı gedənlər</dt>
              <dd className="mt-1">{ok.length ? ok.map((t) => <div key={t}>{t}</div>) : "Normaya yaxın və ya normadan yüksək göstərici yoxdur"}</dd></div>];
          })}</dl> : (
            <ul className="max-w-[70ch] space-y-3">
              {(items.alerts ?? []).map((a, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 ${a.kind === "red_day" ? "rounded-full bg-bad" : "rotate-45 bg-warn"}`} />
                  <span className="num">{shortDate(String(a.date))} {a.kind === "red_day" ? `qırmızı gün, OEE ${pct(Number(a.oee))}` : `diqqət siqnalı ${a.location}`}</span>
                </li>
              ))}
              {!items.alerts?.length && <li className="text-dim">Son 7 gündə xəbərdarlıq yoxdur.</li>}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
