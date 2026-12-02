"use client";
import { useEffect, useRef, useState } from "react";
import Brief from "@/components/Brief";
import Chat from "@/components/Chat";
import DayPanel from "@/components/DayPanel";
import Header from "@/components/Header";
import OeeChart from "@/components/OeeChart";
import Report from "@/components/Report";
import Trace from "@/components/Trace";
import { ErrorBox } from "@/components/ui";
import { getOverview, investigate } from "@/lib/api";
import type { Overview, Result, Step } from "@/lib/types";

const CREDIT = "Data: P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd — zenodo.org/records/17855209 (CC BY 4.0)";

export default function Home() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    getOverview().then((o) => { setOv(o); setSel(o.red_days[o.red_days.length - 1] ?? o.days.at(-1)?.date ?? ""); })
      .catch(() => setErr("API ilə əlaqə qurulmadı. Serverin işlədiyini yoxlayın (uvicorn api:app --port 8000)."));
    return () => stop.current();
  }, []);

  const pick = (d: string) => { stop.current(); setSel(d); setSteps([]); setResult(null); setRunning(false); };
  const run = () => {
    stop.current(); setSteps([]); setResult(null); setRunning(true);
    stop.current = investigate(sel, (s) => {
      setSteps((p) => [...p, s]);
      if (s.type === "final" && s.result) setResult(s.result as Result);
    }, () => setRunning(false));
  };

  return (
    <main className="mx-auto w-full max-w-[1360px] px-5 py-6 lg:px-8">
      <Header ov={ov} selected={sel} onPick={pick} />
      {err && <div className="mb-4"><ErrorBox>{err}</ErrorBox></div>}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">{ov && <OeeChart days={ov.days} onsets={ov.onsets} selected={sel} onPick={pick} />}</div>
        <div className="lg:col-span-4"><Brief /></div>
        <div className="lg:col-span-12">{ov && <DayPanel day={ov.days.find((d) => d.date === sel)} days={ov.days} running={running} onRun={run} />}</div>
        <div className="lg:col-span-4"><Trace steps={steps} running={running} /></div>
        <div className="space-y-4 lg:col-span-8">
          <Report date={sel} r={result} />
          {result && <Chat date={sel} />}
        </div>
      </div>
      <footer className="mt-10 border-t border-line pt-4 text-xs text-dim">{ov?.source ?? CREDIT}</footer>
    </main>
  );
}
