"use client";
import { useCallback, useEffect, useState } from "react";
import { getBrief } from "@/lib/api";
import { ErrorBox, Title } from "./ui";

export default function Brief() {
  const [items, setItems] = useState<string[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    setItems(null); setErr("");
    getBrief().then(setItems).catch((e) => setErr(e.message || "Brifinq yüklənmədi"));
  }, []);
  useEffect(load, [load]);
  return (
    <section className="card flex h-full flex-col p-5">
      <Title right={<button onClick={load} className="rounded border border-line px-3 py-1 text-xs text-accent hover:bg-accent/10">Yenilə</button>}>
        Səhər brifinqi
      </Title>
      {err ? <ErrorBox>{err}</ErrorBox> : !items ? <p className="text-sm text-dim">Yüklənir…</p> : (
        <ul className="space-y-3 text-sm leading-relaxed">
          {items.map((b, i) => (
            <li key={i} className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{b}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
