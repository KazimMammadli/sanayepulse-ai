import { MOCK_BRIEF, MOCK_EVENTS, MOCK_OVERVIEW, mockChat, mockStream } from "./mock";
import type { EventRow, Overview, Step } from "./types";

export const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000";
const MOCK = process.env.NEXT_PUBLIC_MOCK === "1";

const get = async <T,>(path: string): Promise<T> => {
  const r = await fetch(API + path);
  if (!r.ok) throw new Error(`Server cavabı: ${r.status}`);
  return r.json();
};

export const getOverview = (): Promise<Overview> => (MOCK ? Promise.resolve(MOCK_OVERVIEW) : get("/api/overview"));

// Brief shape is not pinned by the contract: accept {bullets}, {brief:[..]} or a plain array/string.
export async function getBrief(asOf?: string): Promise<string[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b: any = MOCK ? MOCK_BRIEF : await get(`/api/brief${asOf ? `?as_of=${asOf}` : ""}`);
  const x = Array.isArray(b) ? b : b?.bullets ?? b?.brief ?? b?.text ?? [];
  return (Array.isArray(x) ? x : String(x).split("\n")).map(String).filter(Boolean);
}

export async function getEvents(ids: string[]): Promise<EventRow[]> {
  if (!ids.length) return [];
  if (MOCK) return MOCK_EVENTS.filter((e) => ids.includes(e.id));
  const r = await get<EventRow[] | { events: EventRow[] }>(`/api/events?ids=${ids.join(",")}`);
  return Array.isArray(r) ? r : r.events ?? [];
}

const errStep = (m: string): Step => ({ type: "error", message: m });

export function investigate(date: string, onStep: (s: Step) => void, onEnd: () => void): () => void {
  if (MOCK) return mockStream(date, onStep, onEnd);
  const es = new EventSource(`${API}/api/investigate?date=${date}`);
  let done = false;
  const finish = () => { if (!done) { done = true; es.close(); onEnd(); } };
  es.onmessage = (e) => { try { onStep(JSON.parse(e.data)); } catch { onStep(errStep("Cavab oxunmadı")); } };
  es.addEventListener("end", finish);
  es.onerror = () => { if (!done) onStep(errStep("API ilə əlaqə kəsildi")); finish(); };
  return () => { done = true; es.close(); };
}

export function chat(date: string, question: string, history: unknown[], onStep: (s: Step) => void, onEnd: () => void): () => void {
  if (MOCK) return mockChat(onStep, onEnd);
  const ctl = new AbortController();
  (async () => {
    try {
      const r = await fetch(`${API}/api/chat`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: ctl.signal,
        body: JSON.stringify({ date, question, history }),
      });
      if (!r.ok || !r.body) throw new Error(`Server cavabı: ${r.status}`);
      const rd = r.body.getReader(), dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const p of parts) {
          const line = p.split("\n").find((l) => l.startsWith("data:"));
          if (line) try { onStep(JSON.parse(line.slice(5).trim())); } catch { /* skip malformed */ }
        }
      }
    } catch (e) {
      if (!ctl.signal.aborted) onStep(errStep("API ilə əlaqə qurula bilmədi"));
    }
    onEnd();
  })();
  return () => ctl.abort();
}
