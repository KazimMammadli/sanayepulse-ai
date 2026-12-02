"use client";
import type { Result } from "@/lib/types";
import { Evidence, Title } from "./ui";

const ICON = { "təsdiqləndi": "✓", "rədd edildi": "✕", "ehtimal": "?" } as const;
const PRIO = { "Təcili": "border-ink bg-lime text-ink font-semibold", "Planlı": "border-data text-data", "Müşahidə": "border-line text-dim" } as const;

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
        {r ? <p className="text-base leading-relaxed">{r.what_happened}</p> : WAIT}
      </section>
      <section className="card p-5">
        <Title>2. Mümkün səbəb nədir?</Title>
        {!r && WAIT}
        {r && !r.causes.length && <p className="text-sm text-dim">Səbəb müəyyən etmək üçün məlumat kifayət deyil.</p>}
        <div className="space-y-4">
          {r?.causes.map((c, i) => (
            <article key={i} className={`border-l-2 pl-4 ${c.status === "təsdiqləndi" ? "border-ok" : c.status === "rədd edildi" ? "border-line opacity-70" : "border-data"}`}>
              <h3 className="font-medium">{ICON[c.status]} {c.title} <span className="text-xs font-normal text-dim">({c.status})</span></h3>
              <p className="mt-1 text-sm leading-relaxed text-fg">{c.reasoning}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {c.audit != null && <span className="num inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-lime"><i className="h-1.5 w-1.5 rounded-full bg-lime" />Müstəqil yoxlama (HAL-X): {Math.round(c.audit * 100)}%</span>}
                {c.audit_disagrees && <span className="rounded-full border border-warn px-2.5 py-0.5 text-warn">⚠ auditor razı deyil</span>}
              </div>
              <Evidence ids={c.evidence_ids} />
            </article>
          ))}
        </div>
      </section>
      <section className="card p-5">
        <Title right={<button onClick={download} disabled={!r} className="rounded-full border border-line-2 px-3 py-1 text-xs hover:bg-lime disabled:opacity-40">Yüklə (.md)</button>}>
          3. Nəyi yoxlamaq lazımdır?
        </Title>
        {!r && WAIT}
        {r && <><ul className="space-y-2 text-sm">
          {r.checklist.map((c, i) => <li key={i} className="flex gap-2"><span className="text-dim">☐</span>{c}</li>)}
          {!r.checklist.length && <li className="text-dim">Yoxlama tələb olunmur.</li>}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-sm">
          <span>Məsul: <b className="font-medium">{r.responsible}</b></span>
          <span className={`rounded-full border px-3 py-0.5 text-xs ${PRIO[r.priority] ?? PRIO["Müşahidə"]}`}>{r.priority}</span>
        </div></>}
      </section>
    </div>
  );
}
