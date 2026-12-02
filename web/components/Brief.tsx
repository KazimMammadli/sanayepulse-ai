"use client";
import { useCallback, useEffect, useState } from "react";
import { getBrief, type Brief as B } from "@/lib/api";
import { ErrorBox, Title } from "./ui";

export default function Brief() {
  const [items, setItems] = useState<B | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    setItems(null); setErr("");
    getBrief().then(setItems).catch((e) => setErr(e.message || "Brifinq yüklənmədi"));
  }, []);
  useEffect(load, [load]);
  return (
    <section className="card flex h-full flex-col p-5">
      <Title right={<button onClick={load} className="rounded border border-line px-3 py-1 text-xs text-accent hover:bg-bg">Yenilə</button>}>
        Səhər brifinqi
      </Title>
      {err ? <ErrorBox>{err}</ErrorBox> : !items ? <p className="text-sm text-dim">Yüklənir…</p> : (
        <div className="space-y-3 text-sm leading-relaxed">
          {items.text ? <p className="whitespace-pre-line">{items.text.replace(/^[-*] /gm, "• ")}</p> : (
            <ul className="space-y-2">
              {items.alerts.map((a, i) => (
                <li key={i} className="flex gap-2">
                  <span className={`mt-2 h-2 w-2 shrink-0 ${a.kind === "red_day" ? "rounded-full bg-bad" : "rotate-45 bg-warn"}`} />
                  <span className="num">{String(a.date)} {a.kind === "red_day" ? `qırmızı gün, OEE ${Math.round(Number(a.oee) * 100)}%` : `erkən siqnal ${a.location}`}</span>
                </li>
              ))}
              {!items.alerts.length && <li className="text-dim">Son 7 gündə xəbərdarlıq yoxdur.</li>}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
