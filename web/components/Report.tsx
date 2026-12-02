"use client";
import type { Result } from "@/lib/types";
import { Evidence, Title } from "./ui";

const ICON = { "təsdiqləndi": "✅", "rədd edildi": "❌", "ehtimal": "❓" } as const;
const PRIO = { "Təcili": "border-bad/50 text-red-300", "Planlı": "border-warn/50 text-amber-300", "Müşahidə": "border-line text-dim" } as const;

function markdown(date: string, r: Result) {
  return [
    `# İş order: ${date}`, "", `**Prioritet:** ${r.priority}`, `**Məsul:** ${r.responsible}`, "",
    "## Nə baş verdi?", r.what_happened, "", "## Yoxlama siyahısı", ...r.checklist.map((c) => `- [ ] ${c}`), "",
  ].join("\n");
}

const WAIT = <p className="text-sm text-dim">Araşdırma başlayanda nəticə burada görünəcək.</p>;

export default function Report({ date, r }: { date: string; r: Result | null }) {
  const download = () => {
    if (!r) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([markdown(date, r)], { type: "text/markdown" }));
    a.download = `is-order-${date}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="space-y-4">
      <section className="card p-5">
        <Title>1. Nə baş verdi?</Title>
        {r ? <p className="text-[15px] leading-relaxed">{r.what_happened}</p> : WAIT}
      </section>
      <section className="card p-5">
        <Title>2. Mümkün səbəb nədir?</Title>
        {!r && WAIT}
        {r && !r.causes.length && <p className="text-sm text-dim">Səbəb müəyyən etmək üçün məlumat kifayət deyil.</p>}
        <div className="space-y-4">
          {r?.causes.map((c, i) => (
            <article key={i} className={`border-l-2 pl-4 ${c.status === "təsdiqləndi" ? "border-accent" : c.status === "rədd edildi" ? "border-line opacity-70" : "border-warn"}`}>
              <h3 className="font-medium">{ICON[c.status]} {c.title} <span className="text-xs font-normal text-dim">({c.status})</span></h3>
              <p className="mt-1 text-sm leading-relaxed text-fg/80">{c.reasoning}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {c.audit != null && <span className="num rounded border border-accent/40 px-2 py-0.5 text-accent">Müstəqil yoxlama (HAL-X): {Math.round(c.audit * 100)}%</span>}
                {c.audit_disagrees && <span className="rounded border border-warn/50 px-2 py-0.5 text-amber-300">⚠ auditor razı deyil</span>}
              </div>
              <Evidence ids={c.evidence_ids} />
            </article>
          ))}
        </div>
      </section>
      <section className="card p-5">
        <Title right={<button onClick={download} disabled={!r} className="rounded border border-accent/50 px-3 py-1 text-xs text-accent hover:bg-accent/10 disabled:opacity-40">Yüklə (.md)</button>}>
          3. Nəyi yoxlamaq lazımdır?
        </Title>
        {!r && WAIT}
        {r && <><ul className="space-y-2 text-sm">
          {r.checklist.map((c, i) => <li key={i} className="flex gap-2"><span className="text-dim">☐</span>{c}</li>)}
          {!r.checklist.length && <li className="text-dim">Yoxlama tələb olunmur.</li>}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-sm">
          <span>Məsul: <b className="font-medium">{r.responsible}</b></span>
          <span className={`rounded border px-2 py-0.5 text-xs ${PRIO[r.priority] ?? PRIO["Müşahidə"]}`}>{r.priority}</span>
        </div></>}
      </section>
    </div>
  );
}
