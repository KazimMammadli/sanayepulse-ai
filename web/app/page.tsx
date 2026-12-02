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

// selected day + 1 working day (skips weekend)
const briefDay = (d: string) => {
  if (!d) return undefined;
  const t = new Date(d + "T12:00:00Z");
  do t.setUTCDate(t.getUTCDate() + 1); while ([0, 6].includes(t.getUTCDay()));
  return t.toISOString().slice(0, 10);
};

export default function Home() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    getOverview().then((o) => { setOv(o); setSel(o.red_days.includes("2025-10-15") ? "2025-10-15" : o.red_days.at(-1) ?? o.days.at(-1)?.date ?? ""); })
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

  const selDay = ov?.days.find((d) => d.date === sel);
  return (
    <main className="mx-auto w-full max-w-[1360px] px-5 py-6 lg:px-8">
      <Header ov={ov} selected={sel} onPick={pick} />
      {err && <div className="mb-5"><ErrorBox>{err}</ErrorBox></div>}
      {selDay?.red && selDay.lead && (
        <div className="step-in mb-5 flex flex-wrap items-center justify-between gap-6 rounded-[30px] bg-ink px-8 py-7 text-paper shadow-[inset_0_0_0_1px_rgba(203,239,79,.25)]">
          <div>
            <div className="label !text-on-ink">Erkən xəbərdarlıq</div>
            <div className="disp mt-3 text-7xl font-semibold text-lime md:text-8xl">{selDay.lead.days} gün</div>
            <p className="mt-3 max-w-xl text-xl text-on-ink">əvvəl <span className="num whitespace-nowrap text-paper">{selDay.lead.date}</span> tarixində <span className="num whitespace-nowrap text-paper">{selDay.lead.location}</span> siqnalı verildi, <span className="num whitespace-nowrap text-paper">{sel}</span> tarixində qəza oldu.</p>
          </div>
          <div className="num flex items-center gap-3 text-[15px] text-on-ink" aria-hidden>
            {selDay.lead.date.slice(5)} <i className="h-2.5 w-2.5 rounded-full bg-warn" /><i className="h-px w-24 bg-lime/60" /><i className="h-2.5 w-2.5 rounded-full bg-bad" /> {sel.slice(5)}
          </div>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">{ov && <OeeChart days={ov.days} onsets={ov.onsets} selected={sel} onPick={pick} />}</div>
        <div className="lg:col-span-4"><Brief asOf={briefDay(sel)} /></div>
        <div className="lg:col-span-12">{ov && <DayPanel day={ov.days.find((d) => d.date === sel)} days={ov.days} running={running} onRun={run} />}</div>
        <div className="self-start lg:sticky lg:top-4 lg:col-span-5"><Trace steps={steps} running={running} /></div>
        <div className="space-y-5 lg:col-span-7">
          <Report date={sel} r={result} />
        </div>
        <div className="lg:col-span-12">{result && <Chat date={sel} />}</div>
      </div>
      <footer className="mt-10 border-t border-line pt-4 text-[13px] text-dim">{ov?.source ?? CREDIT}</footer>
    </main>
  );
}
