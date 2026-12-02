import { MOCK_BRIEF, MOCK_EVENTS, MOCK_OVERVIEW, mockChat, mockStream } from "./mock";
import type { EventRow, Overview, Step } from "./types";

export const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000";
const MOCK = process.env.NEXT_PUBLIC_MOCK === "1";

const NO_SERVER = "Serverlə əlaqə yoxdur";
const get = async <T,>(path: string): Promise<T> => {
  const r = await fetch(API + path).catch(() => { throw new Error(NO_SERVER); });
  if (!r.ok) throw new Error(`Server cavabı: ${r.status}`);
  return r.json();
};

export const getOverview = (): Promise<Overview> => (MOCK ? Promise.resolve(MOCK_OVERVIEW) : get("/api/overview"));

export type Brief = { as_of: string; alerts: Record<string, unknown>[]; text: string | null };
export async function getBrief(asOf?: string): Promise<Brief> {
  if (MOCK) return { as_of: "", alerts: [], text: MOCK_BRIEF.bullets.join("\n") };
  return get(`/api/brief${asOf ? `?as_of=${asOf}` : ""}`);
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
  es.onerror = () => { if (!done) onStep(errStep(NO_SERVER)); finish(); };
  return () => { done = true; es.close(); };
}

export function chat(date: string, question: string, history: unknown[], onStep: (s: Step) => void, onEnd: () => void): () => void {
  if (MOCK) return mockChat(onStep, onEnd);
  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, 25000);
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
      if (timedOut) onStep(errStep("Cavab hazırda əlçatmazdır, bir az sonra yenidən cəhd edin."));
      else if (!ctl.signal.aborted) onStep(errStep(NO_SERVER));
    }
    clearTimeout(timer);
    onEnd();
  })();
  return () => { clearTimeout(timer); ctl.abort(); };
}
