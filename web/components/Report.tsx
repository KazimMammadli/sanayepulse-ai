"use client";
import { useEffect, useRef, useState } from "react";
import type { Result } from "@/lib/types";
import { clean, Evidence, Title } from "./ui";

const ICON = { "təsdiqləndi": "✓", "rədd edildi": "✕", "ehtimal": "?" } as const;
const PRIO = { "Təcili": "border-ink bg-lime text-ink font-semibold", "Planlı": "border-data text-data", "Müşahidə": "border-line text-dim" } as const;

function markdown(date: string, r: Result) {
  return [
    `# İş order: ${date}`, "", `**Prioritet:** ${r.priority}`, `**Məsul:** ${r.responsible}`, "",
    "## Nə baş verdi?", clean(r.what_happened), "", "## Yoxlama siyahısı", ...r.checklist.map((c) => `- [ ] ${clean(c)}`), "",
  ].join("\n");
}

const Num = ({ n }: { n: number }) => <span className="mr-2.5 inline-grid h-7 w-7 place-items-center rounded-full bg-ink text-sm text-lime">{n}</span>;

const WAIT = <p className="rounded-[10px] border border-dashed border-line-2 p-4 text-[15px] text-dim">Araşdırma başlayanda nəticə burada görünəcək.</p>;

export default function Report({ date, r }: { date: string; r: Result | null }) {
  const [more, setMore] = useState(false);
  const text = r ? clean(r.what_happened) : "";
  const p = useRef<HTMLParagraphElement>(null);
  const [clamped, setClamped] = useState(false);
  useEffect(() => {
    setMore(false);
    const check = () => { const e = p.current; if (e && !more) setClamped(e.scrollHeight > e.clientHeight + 1); };
    check(); window.addEventListener("resize", check); return () => window.removeEventListener("resize", check);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const download = () => {
    if (!r) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([markdown(date, r)], { type: "text/markdown" }));
    a.download = `is-order-${date}.md`;
    document.body.appendChild(a); // Firefox ignores clicks on detached anchors
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000); // revoking immediately can cancel the download
  };
  return (
    <div className="space-y-5">
      <section className="card !bg-ink/5 p-5">
        <Title><Num n={1} />Nə baş verdi?</Title>
        {r ? <><p ref={p} className={`max-w-[70ch] leading-normal ${more ? "" : "line-clamp-3"}`}>{text}</p>{(clamped || more) && <button onClick={() => setMore(!more)} className="mt-2 text-[13px] font-semibold underline">{more ? "Daha az" : "Ətraflı"}</button>}</> : WAIT}
      </section>
      <section className="card p-6">
        <Title><Num n={2} />Mümkün səbəb nədir?</Title>
        {!r && WAIT}
        {r && !r.causes.length && <p className="text-[15px] text-dim">Səbəb müəyyən etmək üçün məlumat kifayət deyil.</p>}
        <div className="space-y-4">
          {r?.causes.map((c, i) => (
            <article key={i} className={`border-l-2 pl-4 ${c.status === "təsdiqləndi" ? "border-ok" : c.status === "rədd edildi" ? "border-line opacity-70" : "border-data"}`}>
              <h3 className="flex flex-wrap items-center gap-2 font-semibold">{c.title}<span className={`label rounded-full border px-2.5 py-0.5 ${c.status === "təsdiqləndi" ? "!border-run !text-run" : ""}`}>{ICON[c.status]} {c.status}</span></h3>
              <p className="mt-2 max-w-[70ch] text-[15px] leading-normal text-fg">{clean(c.reasoning)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {c.audit != null && <span className="num inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-lime"><i className="h-1.5 w-1.5 rounded-full bg-lime" />Müstəqil yoxlama (HAL-X): {Math.round(c.audit * 100)}%</span>}
                {c.audit_disagrees && <span className="rounded-full border border-warn px-2.5 py-0.5 text-warn">⚠ auditor razı deyil</span>}
              </div>
              <Evidence ids={c.evidence_ids} />
            </article>
          ))}
        </div>
      </section>
      <section className="card !border-2 !border-ink p-6">
        <Title right={<button onClick={download} disabled={!r} className="rounded-full border border-line-2 px-3 py-1 text-[13px] hover:bg-lime disabled:opacity-40">Yüklə (.md)</button>}>
          <Num n={3} />Nəyi yoxlamaq lazımdır?
        </Title>
        {!r && WAIT}
        {r && <><ul className="space-y-2.5">
          {r.checklist.map((c, i) => <li key={i} className="flex items-start gap-2.5"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-ink" aria-label={c} /><span>{c}</span></li>)}
          {!r.checklist.length && <li className="text-dim">Yoxlama tələb olunmur.</li>}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <span>Məsul: <b className="font-medium">{r.responsible}</b></span>
          <span className={`rounded-full border px-3 py-0.5 text-[13px] ${PRIO[r.priority] ?? PRIO["Müşahidə"]}`}>{r.priority}</span>
        </div></>}
      </section>
    </div>
  );
}
