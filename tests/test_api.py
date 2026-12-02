import json

from fastapi.testclient import TestClient

import agent
from api import app
from tools import run_tool

c = TestClient(app)


def test_overview():
    j = c.get("/api/overview").json()
    assert len(j["days"]) == 62 and len(j["red_days"]) == 7 and j["source"].startswith("Data:")


def test_events():
    j = c.get("/api/events?ids=EVT-159,EVT-001").json()["events"]
    assert {e["id"] for e in j} == {"EVT-159", "EVT-001"} and "note_az" in j[0]


def test_investigate_stream(monkeypatch, tmp_path):
    good = {"what_happened": "x", "checklist": ["a"], "responsible": "r", "priority": "Təcili",
            "causes": [{"title": "t", "reasoning": "r", "evidence_ids": [], "status": "ehtimal"}]}
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    monkeypatch.setattr(agent, "chat", lambda *a, **k: {"role": "assistant", "content": json.dumps(good)})
    t = c.get("/api/investigate?date=2000-01-01").text
    assert '"type": "final"' in t and t.rstrip().endswith("event: end\ndata: {}")


def _cache(tmp_path, monkeypatch):
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    monkeypatch.setattr(agent, "DELAYS", dict.fromkeys(agent.DELAYS, 0))
    steps = [{"type": "tool_call", "name": "get_kpi", "args": {}}, {"type": "tool_result", "name": "get_kpi", "summary": "s"},
             {"type": "final", "result": {"what_happened": "x"}}]
    (tmp_path / "2000-01-01.json").write_text(json.dumps(steps))
    return steps


def _events(t):
    return [json.loads(l[6:]) for l in t.splitlines() if l.startswith("data: ") and l != "data: {}"]


def test_replay_streams_cache_without_flag(monkeypatch, tmp_path):
    steps = _cache(tmp_path, monkeypatch)
    monkeypatch.setattr(agent, "investigate", lambda d: (_ for _ in ()).throw(AssertionError("live called")))
    assert _events(c.get("/api/investigate?date=2000-01-01").text) == steps


def test_replay_missing_cache_goes_live(monkeypatch, tmp_path):
    _cache(tmp_path, monkeypatch)
    monkeypatch.setattr(agent, "investigate", lambda d: iter([{"type": "final", "result": {"live": d}}]))
    assert _events(c.get("/api/investigate?date=1999-01-01").text)[0]["result"] == {"live": "1999-01-01"}


def test_live_mode_skips_cache(monkeypatch, tmp_path):
    _cache(tmp_path, monkeypatch)
    monkeypatch.setattr(agent, "investigate", lambda d: iter([{"type": "final", "result": {"live": 1}}]))
    assert _events(c.get("/api/investigate?date=2000-01-01&mode=live").text)[0]["result"] == {"live": 1}


def test_overview_lead_ratio():
    d = {x["date"]: x for x in c.get("/api/overview").json()["days"]}
    lead = d["2025-10-15"]["lead"]
    assert lead["location"] == "Kəsici" and lead["days"] == 6 and isinstance(lead.get("ratio"), float)


def test_overview_one_normal_and_one_ratio():
    j = c.get("/api/overview").json()
    d = {x["date"]: x for x in j["days"]}
    assert d["2025-09-22"]["normal"] is None
    assert d["2025-10-15"]["normal"] == run_tool("compare_with_baseline", {"date": "2025-10-15"})["baseline_median_10d"]
    lead = d["2025-10-15"]["lead"]  # the lead's ratio is the onset's ratio
    assert [o["ratio"] for o in j["onsets"] if (o["date"], o["location"]) == (lead["date"], lead["location"])] == [lead["ratio"]]
