"""Export the data the UI needs to web/public/demo/*.json (Vercel static demo, no Python backend, NO LLM calls).

Run from the repo root with the backend's env:  python scripts/export_static.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import agent  # noqa: E402
import api  # noqa: E402
from detect import load_events, load_oee  # noqa: E402
from llm import LLMError  # noqa: E402

OUT = ROOT / "web" / "public" / "demo"


def _no_llm(*_a, **_k):
    raise LLMError("static export: LLM disabled")


agent.chat = _no_llm  # morning_brief then returns facts + alerts with text=None


def dump(name: str, obj) -> None:
    (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))


def brief_text(facts: dict, checklist: list[str]) -> str:
    """Deterministic stand-in for the LLM brief: the ready-made fact lines, one per row (the UI labels them)."""
    lines = [facts["oee_line"], facts["day_line"], f"Ən zəif komponent: {facts['weakest_component']}"]
    if facts["top_stops"]:
        lines.append(facts["stops_line"])
    lines += facts["signal_lines"]
    lines += checklist[:1]  # first checklist item starts with the plant role (Mexanik: ...)
    return "\n".join("- " + l for l in lines)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    dump("overview.json", api.overview())

    ev = load_events()
    dump("events.json", {r.id: {"id": r.id, "location": r.location, "minutes": round(float(r.minutes), 1),
                                "note": r.note, "note_az": r.note_az, "type": r.type} for r in ev.itertuples()})

    cached = {}  # date -> cached final result
    for f in sorted((ROOT / "cache").glob("*.json")):
        steps = json.loads(f.read_text())
        cached[f.stem] = [s for s in steps if s["type"] == "final"][-1]["result"]
        dump(f"investigate-{f.stem}.json", steps)

    un = ev[ev.type == "Unplanned"].groupby("location").minutes.sum().sort_values(ascending=False).head(6)
    chat = {"totals": "Bütün dövr üzrə plansız dayanma (dəq): " + "; ".join(f"{l or 'naməlum'} {m:.0f}" for l, m in un.items()),
            "days": {}}  # per-day context for the static chat route (no EVT ids, no audit numbers)

    days = [d.strftime("%Y-%m-%d") for d in load_oee().date]
    for d in days:
        try:
            b = agent.morning_brief(d)
        except Exception:  # first day has no 10-day baseline; same fallback as /api/brief
            b = {"as_of": d, "alerts": [], "text": None}
        else:
            b["text"] = brief_text(b["facts"], cached.get(d, {}).get("checklist", []))
            r = cached.get(d)
            top = ev[ev.date == d].sort_values("minutes", ascending=False).head(20)
            chat["days"][d] = {
                "kpi": f"{b['facts']['oee_line']}; {b['facts']['day_line']}".replace("p.p.", "faiz bəndi"),
                "events": [f"{e.location or 'naməlum'} {e.minutes:.0f} dəq, {'plansız' if e.type == 'Unplanned' else 'planlı'}"
                           + (f": {e.note_az or e.note}" if (e.note_az or e.note) else "") for e in top.itertuples()],
                "result": r and {
                    "what_happened": agent._clean(r["what_happened"]),
                    "causes": [{"title": agent._clean(c["title"]), "reasoning": agent._clean(c["reasoning"]), "status": c["status"]} for c in r["causes"]],
                    "checklist": [agent._clean(x) for x in r["checklist"]], "responsible": r["responsible"], "priority": r["priority"]}}
        dump(f"brief-{d}.json", b)
    dump("chat-context.json", chat)
    print(f"overview, {len(ev)} events, {len(cached)} investigations, {len(days)} briefs -> {OUT}")


if __name__ == "__main__":
    main()
