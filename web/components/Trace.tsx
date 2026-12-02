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
          if (s.type === "tool_call")
            return <li key={i} className="num text-xs">🔧 <span className="text-accent">{s.name}</span> <span className="text-dim">{s.args ? JSON.stringify(s.args) : ""}</span></li>;
          if (s.type === "tool_result")
            return (
              <li key={i} className="num pl-5 text-xs text-dim">→ {String(s.summary ?? s.result ?? "")}
                {s.cached && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-dim">keş</span>}
              </li>
            );
          if (s.type === "final") return <li key={i} className="text-xs text-ok">✓ Hesabat hazırdır{s.cached && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-dim">keş</span>}</li>;
          return null;
        })}
        {!steps.length && !running && <li className="text-xs text-dim">“Araşdır” düyməsinə basın.</li>}
      </ol>
    </section>
  );
}
