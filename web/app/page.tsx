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
import type { Onset, Overview, Result, Step } from "@/lib/types";

const CREDIT = "Data: P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd — zenodo.org/records/17855209 (CC BY 4.0)";

function Risk({ ov, sel }: { ov: Overview | null; sel: string }) {
  if (!ov || !sel) return null;
  const from = new Date(new Date(sel + "T12:00:00Z").getTime() - 6 * 864e5).toISOString().slice(0, 10);
  const o = ov.onsets.filter((x) => x.date >= from && x.date <= sel).sort((a, b) => b.date.localeCompare(a.date))[0] as (Onset & { ratio?: number }) | undefined;
  if (!o) return <p className="mb-4 rounded-[10px] border border-line px-4 py-3 text-[15px] text-dim">Aktiv qəza riski yoxdur</p>;
  return (
    <div className="mb-4 rounded-[10px] border border-warn bg-warn/10 px-4 py-3 text-[15px]">
      <div className="font-semibold">⚠ Qəza riski proqnozu · {o.location} · Yüksək</div>
      <p className="mt-1 leading-normal">Təkrarlanan kiçik dayanmalar normadan {o.ratio ? <b>{o.ratio}× </b> : ""}çoxdur — yaxın günlərdə böyük dayanma ehtimalı var.</p>
      <p className="mt-1 text-dim">Tövsiyə: profilaktik yoxlama planlaşdırın.</p>
    </div>
  );
}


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
      <Header />
      {err && <div className="mb-5"><ErrorBox>{err}</ErrorBox></div>}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 space-y-5 lg:col-span-8">
          {ov && <OeeChart days={ov.days} onsets={ov.onsets} selected={sel} onPick={pick} />}
          {ov && <DayPanel day={selDay} days={ov.days} running={running} onRun={run} />}
          <div className="pt-3">
            <h2 className="disp text-3xl font-semibold">Dərin araşdırma: {sel} niyə pisləşdi?</h2>
            <p className="label mt-2">Seçilmiş gün üzrə Sİ araşdırması</p>
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-5">
            <div className="xl:col-span-2"><Trace steps={steps} running={running} /></div>
            <div className="xl:col-span-3"><Report date={sel} r={result} /></div>
          </div>
        </div>
        <div className="lg:col-span-4"><Brief asOf={briefDay(sel)} risk={<Risk ov={ov} sel={sel} />} /></div>
        <Chat date={sel} />
      </div>
      <footer className="mt-10 border-t border-line pt-4 text-[13px] text-dim">{ov?.source ?? CREDIT}</footer>
    </main>
  );
}
