"use client";
import type { Step } from "@/lib/types";
import { ErrorBox, Title } from "./ui";

export default function Trace({ steps, running }: { steps: Step[]; running: boolean }) {
  return (
    <section className="card p-6">
      <Title right={running ? <span className="label flex items-center gap-1.5 !text-ink"><i className="live h-2 w-2 rounded-full bg-lime ring-1 ring-ink" />canlı</span> : null}>Agentin izi</Title>
      <ol className="space-y-2.5 text-[13px]">
        {steps.map((s, i) => {
          if (s.type === "error") return <li key={i}><ErrorBox>{String(s.message ?? "Naməlum xəta")}</ErrorBox></li>;
          const hx = String(s.name ?? "").startsWith("HAL-X");
          if (hx && s.type === "tool_call" && steps[i + 1]?.type === "tool_result") return null;
          if (hx)
            return (
              <li key={i} className="step-in inline-flex items-center gap-2 rounded-full bg-ink px-4 py-1.5 text-[13px] font-semibold text-lime"><i className="h-1.5 w-1.5 rounded-full bg-lime" />Müstəqil auditor (HAL-X THX-02)
                {s.type === "tool_result" && <span className="num ml-2 font-normal">{String(s.summary ?? "")}</span>}
              </li>
            );
          if (s.type === "tool_call")
            return <li key={i} className="num step-in"><i className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-ink-2" /><span className="font-semibold">{s.name}</span> <span className="text-dim">{s.args ? JSON.stringify(s.args) : ""}</span></li>;
          if (s.type === "tool_result")
            return (
              <li key={i} className="num step-in pl-5 text-[13px] text-dim">→ {String(s.summary ?? s.result ?? "")}
                {s.cached && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-dim">keş</span>}
              </li>
            );
          if (s.type === "final") return <li key={i} className="space-y-2">
            {!steps.some((x) => String(x.name ?? "").startsWith("HAL-X")) && s.result?.causes?.some((c: { audit: number | null }) => c.audit != null) && (
              <div className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-1.5 text-[13px] font-semibold text-lime"><i className="h-1.5 w-1.5 rounded-full bg-lime" />Müstəqil auditor (HAL-X THX-02)
                <span className="num ml-2 font-normal">{s.result.causes.filter((c: { audit: number | null }) => c.audit != null).map((c: { audit: number }) => `${Math.round(c.audit * 100)}%`).join(" · ")}</span>
              </div>)}
            <div className="text-[13px] font-semibold">✓ Hesabat hazırdır{s.cached && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-dim">keş</span>}</div></li>;
          return null;
        })}
        {!steps.length && !running && <li className="rounded-[10px] border border-dashed border-line-2 p-4 text-[15px] text-dim">Agentin addımları burada canlı görünəcək. “Araşdır” düyməsinə basın.</li>}
      </ol>
    </section>
  );
}
