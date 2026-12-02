"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getEvents } from "@/lib/api";
import type { Result } from "@/lib/types";
import { clean, Evidence, shortDate, Title } from "./ui";

const ICON = { "təsdiqləndi": "✓", "rədd edildi": "✕", "ehtimal": "?" } as const;
const PRIO = { "Təcili": "border-ink bg-lime text-ink font-semibold", "Planlı": "border-data text-data", "Müşahidə": "border-line text-dim" } as const;

const CHECK = /yoxla|test et|ölç|bax|nəzarət et|diaqnoz/i; // inspection verbs: the rest of the list are follow-up recommendations
const roleOf = (c: string) => c.match(/^([^:]{2,30}):/)?.[1];
function split(r: Result) {
  const items = r.checklist.map(clean);
  const checks = items.filter((c) => CHECK.test(c));
  return { checks, extra: items.filter((c) => !CHECK.test(c)), roles: [...new Set(checks.map(roleOf).filter((x): x is string => !!x))] };
}

// Printable work order: hidden on screen, the only thing visible in print (see .workorder in globals.css)
function WorkOrder({ date, r }: { date: string; r: Result }) {
  const { checks, extra, roles } = split(r);
  const [equip, setEquip] = useState<string[]>([]);
  const ids = r.causes.filter((c) => c.status !== "rədd edildi").flatMap((c) => c.evidence_ids);
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    getEvents(ids).then((e) => live && setEquip([...new Set(e.map((x) => x.location).filter(Boolean))])).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const line = (k: string) => <div key={k} className="mt-5">{k}: ______________________ &nbsp; Tarix: ______________</div>;
  return createPortal(
    <div className="workorder">
      <h1>İş tapşırığı</h1>
      <dl>
        <dt>Zavod / xətt</dt><dd>Kərpic istehsal xətti</dd>
        <dt>Tarix</dt><dd>{shortDate(date)} {date.slice(0, 4)}</dd>
        <dt>Prioritet</dt><dd>{r.priority}</dd>
        {roles.length > 0 && <><dt>İcraçılar</dt><dd>{roles.join(" · ")}</dd></>}
        {equip.length > 0 && <><dt>Avadanlıq</dt><dd>{equip.join(", ")}</dd></>}
      </dl>
      <h2>Yoxlama siyahısı</h2>
      <ul className="checks">{checks.map((c, i) => <li key={i}><i />{c}</li>)}</ul>
      {extra.length > 0 && <><h2>Əlavə tövsiyələr</h2><ul>{extra.map((c, i) => <li key={i}>{c}</li>)}</ul></>}
      <h2>Yoxladı</h2>
      {(roles.length ? roles : ["Yoxladı"]).map(line)}
      <footer>SənayePulse AI</footer>
    </div>, document.body);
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
  const printPdf = () => { // the browser's print dialog saves as PDF; the title becomes the default file name
    const t = document.title;
    document.title = `Is-tapsirigi-${date}`;
    window.print();
    document.title = t;
  };
  const { checks, extra, roles } = r ? split(r) : { checks: [], extra: [], roles: [] };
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
              <h3 className="flex flex-wrap items-center gap-2 font-semibold">{clean(c.title)}<span className={`label rounded-full border px-2.5 py-0.5 ${c.status === "təsdiqləndi" ? "!border-run !text-run" : ""}`}>{ICON[c.status]} {c.status}</span></h3>
              <p className="mt-2 max-w-[70ch] text-[15px] leading-normal text-fg">{clean(c.reasoning)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {c.audit != null && <span className="num inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-lime"><i className="h-1.5 w-1.5 rounded-full bg-lime" />Müstəqil yoxlama (HAL-X): {Math.round(c.audit * 100)}%</span>}
                {c.audit_disagrees && <span className="rounded-full border border-warn px-2.5 py-0.5 text-warn">⚠ müstəqil yoxlama razı deyil</span>}
              </div>
              <Evidence ids={c.evidence_ids} />
            </article>
          ))}
        </div>
      </section>
      <section className="card !border-2 !border-ink p-6">
        <Title right={<button onClick={printPdf} disabled={!r} className="rounded-full border border-line-2 px-3 py-1 text-[13px] hover:bg-lime disabled:opacity-40">PDF yüklə</button>}>
          <Num n={3} />Nəyi yoxlamaq lazımdır?
        </Title>
        {!r && WAIT}
        {r && <><ul className="space-y-2.5">
          {checks.map((c, i) => <li key={i} className="flex items-start gap-2.5"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-ink" aria-label={c} /><span>{c}</span></li>)}
          {!checks.length && <li className="text-dim">Yoxlama tələb olunmur.</li>}
        </ul>
        {extra.length > 0 && <details className="mt-4 text-[13px] text-dim">
          <summary className="cursor-pointer font-medium">Əlavə tövsiyələr ({extra.length})</summary>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">{extra.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </details>}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          {roles.length > 0 && <span>İcraçılar: <b className="font-medium">{roles.join(" · ")}</b></span>}
          <span className={`rounded-full border px-3 py-0.5 text-[13px] ${PRIO[r.priority] ?? PRIO["Müşahidə"]}`}>{r.priority}</span>
        </div></>}
        {r && <WorkOrder date={date} r={r} />}
      </section>
    </div>
  );
}
