// Chat for the static Vercel demo: Groq chat completions, no tools, context = the day's cached result + events.
// No `runtime` export: cacheComponents forbids it, and Node.js is the default.
import chatContext from "@/public/demo/chat-context.json";

type DayCtx = { kpi: string; events: string[]; result: unknown };
const DAYS = chatContext.days as Record<string, DayCtx>;

const URL_ = "https://api.groq.com/openai/v1/chat/completions";
const MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
const DEADLINE_MS = 20_000;
const UNAVAILABLE = "Cavab hazırda əlçatmazdır, bir az sonra yenidən cəhd edin.";
const RULES =
  "Sən kərpic zavodunun OEE göstəricilərini izah edən köməkçisən. Yalnız aşağıdakı məlumata əsaslan, rəqəm uydurma; məlumat yoxdursa, bunu açıq de. " +
  "Cavab 2-4 cümlədən ibarət sadə Azərbaycan nəsri olsun: markdown, ulduz, siyahı və JSON olmasın. " +
  "Hadisə identifikatorları (EVT-...) yazma. İngilis göstərici sözləri yazma: Mövcudluq, Performans, Keyfiyyət, plansız de. " +
  "Planlı dayanmalar səbəb deyil, kontekstdir. Avadanlıq adlarını verildiyi kimi yaz.";

const sse = (step: object) =>
  new Response(`data: ${JSON.stringify(step)}\n\n`, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" } });
const unavailable = () => sse({ type: "error", message: UNAVAILABLE });

// Models x keys, rotating on 429/any error; whole call stays within DEADLINE_MS. Returns null when nothing answered.
async function complete(messages: object[]): Promise<string | null> {
  const keys = (process.env.LLM_API_KEYS ?? "").split(",").map((k) => k.trim()).filter(Boolean);
  const end = Date.now() + DEADLINE_MS;
  for (const model of MODELS) {
    for (const key of keys) {
      const left = end - Date.now();
      if (left <= 0) return null;
      try {
        const r = await fetch(URL_, {
          method: "POST", signal: AbortSignal.timeout(left),
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: 1200 }),
        });
        if (!r.ok) continue;
        const text = ((await r.json()).choices?.[0]?.message?.content ?? "") as string;
        const plain = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/\s*EVT-\d+/g, "").replace(/[*#`]/g, "").replace(/\s*\n+\s*/g, " ").trim();
        if (plain) return plain;
      } catch { /* timeout or network error: next key */ }
    }
  }
  return null;
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const day = typeof b?.date === "string" ? DAYS[b.date] : undefined;
  const q = typeof b?.question === "string" ? b.question.trim().slice(0, 500) : "";
  if (!day || !q) return sse({ type: "error", message: "Sual və ya tarix düzgün deyil." });

  const history = (Array.isArray(b.history) ? b.history : []).slice(-6)
    .filter((m: { role?: string; content?: unknown }) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
    .map((m: { role: string; content: string }) => ({ role: m.role, content: m.content.slice(0, 800) }));
  const context = [
    `İstifadəçi ${b.date} tarixi haqqında soruşur.`, `Göstəricilər: ${day.kpi}`,
    "Bu günün dayanma qeydləri:\n" + (day.events.map((e) => "- " + e).join("\n") || "- yoxdur"),
    day.result ? "Bu günün araşdırma nəticəsi: " + JSON.stringify(day.result) : "Bu gün üçün araşdırma nəticəsi yoxdur.",
    chatContext.totals,
  ].join("\n");

  const text = await complete([{ role: "system", content: `${RULES}\n${context}` }, ...history, { role: "user", content: q }]);
  return text ? sse({ type: "answer", text, evidence_ids: [] }) : unavailable();
}
