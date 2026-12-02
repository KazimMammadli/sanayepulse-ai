import type { Day, EventRow, Overview, Result, Step } from "./types";

const RED = ["2025-09-30", "2025-10-03", "2025-10-09", "2025-10-14", "2025-10-15", "2025-10-16", "2025-12-01"];
const SKIP = ["2025-10-28", "2025-11-17"]; // 2 non-production weekdays -> 62 days
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

function build(): Day[] {
  const out: Day[] = [];
  for (let d = new Date("2025-09-22T00:00:00Z"); d <= new Date("2025-12-18T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) {
    const wd = d.getUTCDay(), date = d.toISOString().slice(0, 10);
    if (wd === 0 || wd === 6 || SKIP.includes(date)) continue;
    const red = RED.includes(date);
    const oee = date === "2025-10-15" ? 0.14 : red ? 0.3 + rnd() * 0.1 : 0.62 + rnd() * 0.28;
    const q = 0.93 + rnd() * 0.06, p = 0.85 + rnd() * 0.1;
    const a = oee / (q * p);
    out.push({
      date, OEE: oee, Availability: Math.min(a, 0.99), Performance: oee / (Math.min(a, 0.99) * q), Quality: q,
      lost_bricks: Math.round((1 - oee) * 52000 + rnd() * 2000), red,
      lead: date === "2025-10-15" ? { days: 6, location: "CUTTER", date: "2025-10-09" } : null,
    });
  }
  return out;
}

export const MOCK_OVERVIEW: Overview = {
  days: build(),
  red_days: RED,
  onsets: [{ date: "2025-10-09", location: "CUTTER", last7: 3 }, { date: "2025-11-24", location: "DRYER", last7: 2 }],
  source: "Data: P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd — zenodo.org/records/17855209 (CC BY 4.0)",
};

export const MOCK_BRIEF = {
  bullets: [
    "Son qırmızı gün 2025-12-01: OEE bazadan xeyli aşağı düşüb.",
    "CUTTER bölməsində təkrarlanan dayanmalar 2025-10-09-dan görünür.",
    "Ən böyük itki 2025-10-15-də: konveyer dəyişdirilməsi 277 dəq çəkib.",
    "Tövsiyə: CUTTER üçün planlı profilaktik baxış təyin edin.",
  ],
};

export const MOCK_EVENTS: EventRow[] = [
  { id: "EVT-214", location: "CUTTER", minutes: 277, type: "Unplanned", note: "ΔΕΝ ΕΚΟΒΕ ΣΩΣΤΑ ΤΟ 2ο ΣΥΡΜΑ", note_az: "2-ci məftil düz kəsmirdi" },
  { id: "EVT-215", location: "CUTTER", minutes: 35, type: "Unplanned", note: "Conveyor replacement", note_az: "" },
  { id: "EVT-120", location: "PRESS", minutes: 22, type: "Unplanned", note: "Waiting for raw material", note_az: "" },
  { id: "EVT-209", location: "CUTTER", minutes: 41, type: "Unplanned", note: "", note_az: "" },
];

export const MOCK_RESULT: Result = {
  what_happened: "2025-10-15 tarixində OEE 14%-ə düşüb. Əsas itki CUTTER bölməsində konveyerin dəyişdirilməsi (277 dəq) ilə bağlıdır.",
  causes: [
    { title: "CUTTER konveyerinin sıradan çıxması", reasoning: "Bir gündə 277 dəqiqəlik plansız dayanma qeydə alınıb; eyni bölmədə 6 gün əvvəl diqqət siqnalı görünüb.", evidence_ids: ["EVT-214", "EVT-215"], status: "təsdiqləndi", audit: 0.83, audit_disagrees: false },
    { title: "Xammal çatışmazlığı", reasoning: "PRESS-də gözləmə qeydi var, lakin müddəti cəmi 22 dəqiqədir və ümumi itkini izah etmir.", evidence_ids: ["EVT-120"], status: "rədd edildi", audit: 0.01, audit_disagrees: false },
    { title: "Kəsmə məftilinin yeyilməsi", reasoning: "Operator qeydi məftilin düz kəsmədiyini göstərir, lakin təkrarlanma məlumatı azdır.", evidence_ids: ["EVT-214"], status: "ehtimal", audit: 0.4, audit_disagrees: true },
  ],
  checklist: ["CUTTER konveyer yatağını və kəmərini yoxlayın", "Kəsmə məftillərinin vəziyyətini və gərginliyini yoxlayın", "Ehtiyat konveyer hissələrinin anbar qalığını təsdiqləyin"],
  responsible: "Mexanika xidməti rəhbəri",
  priority: "Təcili",
};

const EMPTY: Result = { what_happened: "Bu gün üçün plansız hadisə tapılmadı, məlumat kifayət deyil.", causes: [], checklist: [], responsible: "-", priority: "Müşahidə" };

// Plays the step list with timers; returns a cancel function.
export function mockStream(date: string, onStep: (s: Step) => void, onEnd: () => void): () => void {
  const steps: Step[] = [
    { type: "tool_call", name: "get_day_kpis", args: { date } },
    { type: "tool_result", name: "get_day_kpis", summary: "5 göstərici və baza ilə müqayisə qaytarıldı", cached: true },
    { type: "tool_call", name: "get_unplanned_events", args: { date } },
    { type: "tool_result", name: "get_unplanned_events", summary: date === "2025-10-15" ? "3 plansız hadisə tapıldı" : "Hadisə tapılmadı" },
    { type: "final", result: date === "2025-10-15" ? MOCK_RESULT : EMPTY },
  ];
  const ts = steps.map((s, i) => setTimeout(() => { onStep(s); if (i === steps.length - 1) onEnd(); }, 500 * (i + 1)));
  return () => ts.forEach(clearTimeout);
}

export function mockChat(onStep: (s: Step) => void, onEnd: () => void): () => void {
  const t = setTimeout(() => {
    onStep({ type: "answer", text: "Əsas səbəb CUTTER konveyerinin dəyişdirilməsi olub: 277 dəqiqə plansız dayanma.", evidence_ids: ["EVT-214", "EVT-215"] });
    onEnd();
  }, 800);
  return () => clearTimeout(t);
}
