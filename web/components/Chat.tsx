"use client";
import { useEffect, useRef, useState } from "react";
import { chat } from "@/lib/api";
import type { Step } from "@/lib/types";
import { Evidence, ErrorBox, Title } from "./ui";

type Msg = { role: "user" | "assistant"; text: string; ids?: string[]; error?: boolean };

export default function Chat({ date }: { date: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const cancel = useRef<() => void>(() => {});
  useEffect(() => { setMsgs([]); cancel.current(); setBusy(false); }, [date]);
  useEffect(() => () => cancel.current(), []);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    const history = msgs.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.text }));
    setMsgs((m) => [...m, { role: "user", text: question }]); setQ(""); setBusy(true);
    cancel.current = chat(date, question, history, (s: Step) => {
      if (s.type === "answer") setMsgs((m) => [...m, { role: "assistant", text: String(s.text ?? s.answer ?? s.content ?? ""), ids: s.evidence_ids ?? [] }]);
      else if (s.type === "error") setMsgs((m) => [...m, { role: "assistant", text: String(s.message ?? "Naməlum xəta"), error: true }]);
    }, () => setBusy(false));
  };

  return (
    <section className="card p-6">
      <Title>Sual ver</Title>
      <div className="mb-4 space-y-3">
        {msgs.map((m, i) => m.error ? <ErrorBox key={i}>{m.text}</ErrorBox> : (
          <div key={i} className={m.role === "user" ? "ml-auto w-fit max-w-[80%] rounded-[10px] bg-lime px-4 py-2 text-[15px]" : "max-w-[70ch] text-[15px] leading-relaxed"}>
            {m.text}{m.ids && <Evidence ids={m.ids} />}
          </div>
        ))}
        {busy && <p className="live label !text-ink">● cavab hazırlanır</p>}
      </div>
      <form onSubmit={send} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Məsələn: Niyə bu gün bu qədər kərpic itirildi?"
          className="min-w-0 flex-1 rounded-full border border-line-2 bg-paper px-4 py-2 text-[15px] placeholder:text-dim" aria-label="Sual" />
        <button disabled={busy || !q.trim()} className="rounded-full bg-ink px-5 py-2 text-[15px] font-semibold text-lime disabled:opacity-40">Göndər</button>
      </form>
    </section>
  );
}
