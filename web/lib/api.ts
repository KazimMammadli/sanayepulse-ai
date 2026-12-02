import { MOCK_BRIEF, MOCK_EVENTS, MOCK_OVERVIEW, mockChat, mockStream } from "./mock";
import type { EventRow, Overview, Step } from "./types";

export const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000";
const MOCK = process.env.NEXT_PUBLIC_MOCK === "1";
// Vercel demo: no Python API, data comes from public/demo/*.json (scripts/export_static.py), chat from app/api/chat
const STATIC = process.env.NEXT_PUBLIC_STATIC === "1";

const NO_SERVER = "Serverlə əlaqə yoxdur";
const NO_CACHE = "Bu demo versiyada araşdırma yalnız qırmızı günlər üçün mövcuddur";
const getJson = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url).catch(() => { throw new Error(NO_SERVER); });
  if (!r.ok) throw new Error(`Server cavabı: ${r.status}`);
  return r.json();
};
const get = <T,>(path: string) => getJson<T>(API + path);
const demo = <T,>(name: string) => getJson<T>(`/demo/${name}.json`);

export const getOverview = (): Promise<Overview> =>
  MOCK ? Promise.resolve(MOCK_OVERVIEW) : STATIC ? demo("overview") : get("/api/overview");

export type Brief = { as_of: string; alerts: Record<string, unknown>[]; text: string | null };
export async function getBrief(asOf?: string): Promise<Brief> {
  if (MOCK) return { as_of: "", alerts: [], text: MOCK_BRIEF.bullets.join("\n") };
  if (STATIC) return demo(`brief-${asOf ?? "2025-10-16"}`);
  return get(`/api/brief${asOf ? `?as_of=${asOf}` : ""}`);
}

let allEvents: Promise<Record<string, EventRow>> | undefined;
export async function getEvents(ids: string[]): Promise<EventRow[]> {
  if (!ids.length) return [];
  if (MOCK) return MOCK_EVENTS.filter((e) => ids.includes(e.id));
  if (STATIC) {
    const all = await (allEvents ??= demo<Record<string, EventRow>>("events").catch((e) => { allEvents = undefined; throw e; }));
    return ids.flatMap((i) => all[i] ?? []);
  }
  const r = await get<EventRow[] | { events: EventRow[] }>(`/api/events?ids=${ids.join(",")}`);
  return Array.isArray(r) ? r : r.events ?? [];
}

const errStep = (m: string): Step => ({ type: "error", message: m });

const DELAYS: Record<string, number> = { tool_call: 700, tool_result: 500, audit: 900, final: 600 }; // same pacing as agent.DELAYS

// Replays public/demo/investigate-<date>.json like the backend's cached replay (sleep, then emit each step).
function replay(date: string, onStep: (s: Step) => void, onEnd: () => void): () => void {
  let stopped = false, timer: ReturnType<typeof setTimeout>;
  (async () => {
    const r = await fetch(`/demo/investigate-${date}.json`).catch(() => null);
    const steps: Step[] | null = r?.ok ? await r.json().catch(() => null) : null;
    if (stopped) return;
    if (!steps) { onStep(errStep(r?.status === 404 ? NO_CACHE : NO_SERVER)); return onEnd(); }
    const next = (i: number) => {
      if (i === steps.length) return onEnd();
      const s = steps[i];
      timer = setTimeout(() => { if (!stopped) { onStep(s); next(i + 1); } },
        DELAYS[s.name === "HAL-X THX-02 audit" && s.type === "tool_call" ? "audit" : s.type] ?? 500);
    };
    next(0);
  })();
  return () => { stopped = true; clearTimeout(timer); };
}

export function investigate(date: string, onStep: (s: Step) => void, onEnd: () => void): () => void {
  if (MOCK) return mockStream(date, onStep, onEnd);
  if (STATIC) return replay(date, onStep, onEnd);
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
      const r = await fetch(`${STATIC ? "" : API}/api/chat`, {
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
