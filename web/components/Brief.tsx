"use client";
import { useCallback, useEffect, useState } from "react";
import { getBrief, type Brief as B } from "@/lib/api";
import { ErrorBox, Title } from "./ui";

const LABELS: [RegExp, string][] = [[/^(OEE|Ən zəif|Qırmızı)/, "Vəziyyət"], [/^Ən böyük/, "Əsas problem"], [/xəbərdarlıq/, "Xəbərdarlıq"], [/./, "Tövsiyə"]];
function rows(text: string): [string, string][] {
  const out = new Map<string, string[]>();
  for (const raw of text.split("\n")) {
    const l = raw.replace(/^\s*[-*•]\s*/, "").replace(/\s*\|\s*/g, ". ").replace(/p\.p\./g, "faiz bəndi").replace(/^Ən böyük plansız dayanmalar:\s*/, "").trim();
    if (!l) continue;
    const k = LABELS.find(([re]) => re.test(raw.replace(/^\s*[-*•]\s*/, "")))![1];
    out.set(k, [...(out.get(k) ?? []), l]);
  }
  return [...out].map(([k, v]) => [k, v.join(" · ")]);
}

export default function Brief({ asOf, risk }: { asOf?: string; risk?: React.ReactNode }) {
  const [items, setItems] = useState<B | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    setItems(null); setErr("");
    getBrief(asOf).then(setItems).catch((e) => setErr(e.message || "Brifinq yüklənmədi"));
  }, [asOf]);
  useEffect(load, [load]);
  return (
    <section className="card flex flex-col p-6 lg:sticky lg:top-6 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto">
      <Title right={<button onClick={load} className="rounded-full border border-line-2 px-3 py-1 text-[13px] hover:bg-lime">Yenilə</button>}>
        Səhər brifinqi{items?.as_of ? <> · <span className="num">{items.as_of}</span></> : ""}
      </Title>
      <p className="-mt-2 mb-4 text-[13px] text-dim">Zavodun ümumi vəziyyəti (gündəlik xülasə)</p>
      {risk}
      {err ? <ErrorBox>{err}</ErrorBox> : !items ? <p className="text-[15px] text-dim">Yüklənir…</p> : (
        <div className="space-y-3 text-[15px] leading-normal">
          {items.text ? <dl className="max-w-[70ch] divide-y divide-line">{rows(items.text).map(([k, v]) => <div key={k} className="py-2.5 first:pt-0 last:pb-0"><dt className="label">{k}</dt><dd className="mt-1">{v}</dd></div>)}</dl> : (
            <ul className="max-w-[70ch] space-y-3">
              {(items.alerts ?? []).map((a, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 ${a.kind === "red_day" ? "rounded-full bg-bad" : "rotate-45 bg-warn"}`} />
                  <span className="num">{String(a.date)} {a.kind === "red_day" ? `qırmızı gün, OEE ${Math.round(Number(a.oee) * 100)}%` : `diqqət siqnalı ${a.location}`}</span>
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
