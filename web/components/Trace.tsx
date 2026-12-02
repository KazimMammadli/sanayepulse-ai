"use client";
import type { Step } from "@/lib/types";
import { ErrorBox, Title } from "./ui";

const AUDIT = <span className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-1.5 text-[13px] font-semibold text-lime"><i className="h-1.5 w-1.5 rounded-full bg-lime" />Müstəqil yoxlama (HAL-X)</span>;
const human = (name: string, loc?: string) => ({
  compare_with_baseline: "Göstəricilər adi günlərlə müqayisə edilir",
  get_kpi: "Son günlərin göstəricilərinə baxılır",
  get_downtime_events: "Günün dayanma jurnalı oxunur",
  find_recurring_signals: `${loc ?? "Xətt"}: son 2 həftədə təkrarlanan problemlər axtarılır`,
} as Record<string, string>)[name] ?? "Məlumatlar təhlil edilir";

export default function Trace({ steps, running }: { steps: Step[]; running: boolean }) {
  return (
    <section className="card p-6">
      <Title right={running ? <span className="label flex items-center gap-1.5 !text-ink"><i className="live h-2 w-2 rounded-full bg-lime ring-1 ring-ink" />canlı</span> : null}>Sİ necə araşdırdı</Title>
      <ol className="space-y-3 text-[15px]">
        {steps.filter((s, i) => { // the agent sometimes repeats a call: show each once
          if (s.type !== "tool_call" && s.type !== "tool_result") return true;
          const k = (s.type === "tool_call" ? human(String(s.name), s.args?.location) + "|" + steps[i + 1]?.summary : human(String(steps[i - 1]?.name), steps[i - 1]?.args?.location) + "|" + s.summary);
          return !steps.slice(0, i).some((p, j) => p.type === s.type && (s.type === "tool_call" ? human(String(p.name), p.args?.location) + "|" + steps[j + 1]?.summary : human(String(steps[j - 1]?.name), steps[j - 1]?.args?.location) + "|" + p.summary) === k);
        }).map((s, i, steps) => {
          if (s.type === "error") return <li key={i}><ErrorBox>{String(s.message ?? "Naməlum xəta")}</ErrorBox></li>;
          const hx = String(s.name ?? "").startsWith("HAL-X");
          if (hx && s.type === "tool_call" && steps[i + 1]?.type === "tool_result") return null;
          if (hx) return <li key={i} className="step-in">{AUDIT}{s.type === "tool_result" && <div className="mt-1 text-[13px] text-dim">{String(s.summary ?? "")}</div>}</li>;
          if (s.type === "tool_call") return <li key={i} className="step-in font-medium">{human(String(s.name), s.args?.location)}</li>;
          if (s.type === "tool_result") return <li key={i} className="step-in -mt-2 text-[13px] text-dim">{String(s.summary ?? s.result ?? "")}</li>;
          if (s.type === "final") return <li key={i} className="step-in space-y-2">
            {!steps.some((x) => String(x.name ?? "").startsWith("HAL-X")) && s.result?.causes?.some((c: { audit: number | null }) => c.audit != null) && AUDIT}
            <div className="font-semibold">Hesabat hazırdır</div></li>;
          return null;
        })}
        {!steps.length && !running && <li className="rounded-[10px] border border-dashed border-line-2 p-4 text-dim">Sİ-nin addımları burada canlı görünəcək. “Araşdır” düyməsinə basın.</li>}
      </ol>
    </section>
  );
}
