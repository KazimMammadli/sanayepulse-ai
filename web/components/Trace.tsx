"use client";
import type { Step } from "@/lib/types";
import { ErrorBox, Title } from "./ui";

export default function Trace({ steps, running }: { steps: Step[]; running: boolean }) {
  return (
    <section className="card p-5">
      <Title right={running ? <span className="live text-xs text-accent">● canlı</span> : null}>Agentin izi</Title>
      <ol className="space-y-2 text-sm">
        {steps.map((s, i) => {
          if (s.type === "error") return <li key={i}><ErrorBox>{String(s.message ?? "Naməlum xəta")}</ErrorBox></li>;
          const hx = String(s.name ?? "").startsWith("HAL-X");
          if (hx && s.type === "tool_call" && steps[i + 1]?.type === "tool_result") return null;
          if (hx)
            return (
              <li key={i} className="rounded border border-audit bg-bg px-3 py-2 text-xs font-semibold text-audit">
                ◆ Müstəqil auditor (HAL-X THX-02)
                {s.type === "tool_result" && <span className="num ml-2 font-normal">{String(s.summary ?? "")}</span>}
              </li>
            );
          if (s.type === "tool_call")
            return <li key={i} className="num text-xs">🔧 <span className="text-accent">{s.name}</span> <span className="text-dim">{s.args ? JSON.stringify(s.args) : ""}</span></li>;
          if (s.type === "tool_result")
            return (
              <li key={i} className="num pl-5 text-xs text-dim">→ {String(s.summary ?? s.result ?? "")}
                {s.cached && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-dim">keş</span>}
              </li>
            );
          if (s.type === "final") return <li key={i} className="space-y-2">
            {!steps.some((x) => String(x.name ?? "").startsWith("HAL-X")) && s.result?.causes?.some((c: { audit: number | null }) => c.audit != null) && (
              <div className="rounded border border-audit bg-bg px-3 py-2 text-xs font-semibold text-audit">
                ◆ Müstəqil auditor (HAL-X THX-02)
                <span className="num ml-2 font-normal">{s.result.causes.filter((c: { audit: number | null }) => c.audit != null).map((c: { audit: number }) => `${Math.round(c.audit * 100)}%`).join(" · ")}</span>
              </div>)}
            <div className="text-xs text-ok">✓ Hesabat hazırdır{s.cached && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-dim">keş</span>}</div></li>;
          return null;
        })}
        {!steps.length && !running && <li className="text-xs text-dim">“Araşdır” düyməsinə basın.</li>}
      </ol>
    </section>
  );
}
