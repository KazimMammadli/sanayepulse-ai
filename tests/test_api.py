import json

from fastapi.testclient import TestClient

import agent
from api import app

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
