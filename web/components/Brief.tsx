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

export default function Brief({ asOf }: { asOf?: string }) {
  const [items, setItems] = useState<B | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    setItems(null); setErr("");
    getBrief(asOf).then(setItems).catch((e) => setErr(e.message || "Brifinq yüklənmədi"));
  }, [asOf]);
  useEffect(load, [load]);
  return (
    <section className="card flex h-full flex-col p-5">
      <Title right={<button onClick={load} className="rounded-full border border-line-2 px-3 py-1 text-[13px] hover:bg-lime">Yenilə</button>}>
        Səhər brifinqi{items?.as_of ? <> · <span className="num">{items.as_of}</span></> : ""}
      </Title>
      {err ? <ErrorBox>{err}</ErrorBox> : !items ? <p className="text-[15px] text-dim">Yüklənir…</p> : (
        <div className="space-y-3 text-[15px] leading-normal">
          {items.text ? <dl className="max-w-[70ch] divide-y divide-line">{rows(items.text).map(([k, v]) => <div key={k} className="py-2.5 first:pt-0 last:pb-0"><dt className="label">{k}</dt><dd className="mt-1">{v}</dd></div>)}</dl> : (
            <ul className="max-w-[70ch] space-y-3">
              {(items.alerts ?? []).map((a, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 ${a.kind === "red_day" ? "rounded-full bg-bad" : "rotate-45 bg-warn"}`} />
                  <span className="num">{String(a.date)} {a.kind === "red_day" ? `qırmızı gün, OEE ${Math.round(Number(a.oee) * 100)}%` : `erkən siqnal ${a.location}`}</span>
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
