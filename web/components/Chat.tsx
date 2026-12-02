"use client";
import { useEffect, useRef, useState } from "react";
import { chat } from "@/lib/api";
import type { Step } from "@/lib/types";
import { clean, Evidence, ErrorBox, shortDate } from "./ui";

type Msg = { role: "user" | "assistant"; text: string; ids?: string[]; error?: boolean };

const UNAVAILABLE = "Cavab hazırda əlçatmazdır, bir az sonra yenidən cəhd edin.";
const SUGGEST = ["Bu kəsici əvvəl də xarab olubmu?", "Nəyi birinci yoxlamalıyıq?", "Bu ay ən çox harada dayanma olub?"];

export default function Chat({ date }: { date: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const cancel = useRef<() => void>(() => {});
  useEffect(() => { setMsgs([]); cancel.current(); setBusy(false); }, [date]);
  useEffect(() => () => cancel.current(), []);

  const ask = (question: string) => {
    if (!question || busy) return;
    const history = msgs.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.text }));
    setMsgs((m) => [...m, { role: "user", text: question }]); setQ(""); setBusy(true);
    cancel.current = chat(date, question, history, (s: Step) => {
      if (s.type === "answer") setMsgs((m) => [...m, { role: "assistant", text: String(s.text ?? s.answer ?? s.content ?? "").trim() || UNAVAILABLE, ids: s.evidence_ids ?? [] }]);
      else if (s.type === "error") setMsgs((m) => [...m, { role: "assistant", text: String(s.message ?? "Naməlum xəta"), error: true }]);
    }, () => setBusy(false));
  };
  const send = (e: React.FormEvent) => { e.preventDefault(); ask(q.trim()); };
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [msgs, busy]);

  return (
    <>
      {open && (
        <section role="dialog" aria-label="Sİ köməkçi" className="card fixed bottom-24 right-6 z-50 flex h-[520px] max-h-[calc(100vh-7rem)] w-[380px] max-w-[calc(100vw-3rem)] flex-col !p-0 shadow-[0_28px_56px_-20px_rgba(12,12,13,.55)]">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 className="disp text-xl font-semibold">Sİ köməkçi <span className="label ml-1">{shortDate(date)}</span></h2>
            <button onClick={() => setOpen(false)} aria-label="Bağla" className="grid h-8 w-8 place-items-center rounded-full border border-line-2 hover:bg-lime">✕</button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {!msgs.length && (
              <div className="space-y-2">
                <p className="text-dim">Sualınızı yazın və ya seçin:</p>
                {SUGGEST.map((t) => <button key={t} onClick={() => ask(t)} className="block w-full rounded-[10px] border border-line-2 px-3 py-2 text-left hover:bg-lime">{t}</button>)}
              </div>
            )}
            {msgs.map((m, i) => m.error ? <ErrorBox key={i}>{m.text}</ErrorBox> : (
              <div key={i} className={m.role === "user" ? "ml-auto w-fit max-w-[85%] rounded-[10px] bg-lime px-4 py-2" : "leading-normal"}>
                {m.role === "user" ? m.text : clean(m.text)}{m.ids && <Evidence ids={m.ids} />}
              </div>
            ))}
            {busy && <p className="live label !text-ink">Cavab hazırlanır…</p>}
            <div ref={end} />
          </div>
          <form onSubmit={send} className="flex gap-2 border-t border-line p-4">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sualınızı yazın…" aria-label="Sual"
              className="min-w-0 flex-1 rounded-full border border-line-2 bg-paper px-4 py-2 placeholder:text-dim" />
            <button disabled={busy || !q.trim()} className="rounded-full bg-ink px-5 py-2 font-semibold text-lime disabled:opacity-40">Göndər</button>
          </form>
        </section>
      )}
      <button onClick={() => setOpen(!open)} title="Sİ köməkçiyə sual ver" aria-label="Sİ köməkçiyə sual ver" aria-expanded={open}
        className="fixed bottom-6 right-6 z-50 grid h-14 w-14 place-items-center rounded-full bg-ink text-lime shadow-[0_12px_28px_-8px_rgba(12,12,13,.6)] transition hover:scale-105">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg>
      </button>
    </>
  );
}
