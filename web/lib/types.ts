export type Day = {
  date: string; OEE: number; Availability: number; Performance: number; Quality: number;
  lost_bricks: number; red: boolean;
  // Task 5 must add this to /api/overview per red day (null/absent when no early signal)
  lead?: { days: number; location: string; date: string; ratio?: number } | null;
};
export type Onset = { date: string; location: string; last7: number };
export type Overview = { days: Day[]; red_days: string[]; onsets: Onset[]; source: string };
export type Cause = {
  title: string; reasoning: string; evidence_ids: string[];
  status: "təsdiqləndi" | "rədd edildi" | "ehtimal"; audit: number | null; audit_disagrees: boolean;
};
export type Result = {
  what_happened: string; causes: Cause[]; checklist: string[]; responsible: string;
  priority: "Təcili" | "Planlı" | "Müşahidə";
};
export type EventRow = { id: string; location: string; minutes: number; note: string; note_az: string; type: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Step = { type: string; cached?: boolean; [k: string]: any };
