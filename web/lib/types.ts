export type Day = {
  date: string; OEE: number; Availability: number; Performance: number; Quality: number;
  lost_bricks: number; red: boolean;
  // "normal" = median of the 10 days before (null on the first day): the single source for tiles and brief
  normal?: { OEE: number; Availability: number; Performance: number; Quality: number; lost_bricks: number } | null;
  // earliest attention signal within 14 days before a red day (null/absent when none)
  lead?: { days: number; location: string; date: string; ratio?: number | null } | null;
};
export type Onset = { date: string; location: string; last7: number; ratio?: number | null };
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
