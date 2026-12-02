import pytest

import verifier
from agent import Result

KPI = {"today": {"OEE": 1, "Availability": 1, "unplanned_stop_min": 1}, "baseline_median_10d": {"OEE": 1, "Availability": 1, "unplanned_stop_min": 1}}

def res(status):
    return Result(what_happened="x", checklist=["a"], responsible="Mexanik", priority="Təcili",
                  causes=[{"title": "T", "reasoning": "R", "evidence_ids": ["EVT-1"], "status": status}])

def test_flags_but_keeps_status(monkeypatch):
    monkeypatch.setattr(verifier, "_post", lambda *a, **k: {"answers": {"h": {"noul": 0.2}}})
    c = verifier.audit(res("təsdiqləndi"), "d", KPI, {}).causes[0]
    assert c.status == "təsdiqləndi" and c.audit_disagrees and c.audit == 0.2

def test_keeps_on_agreement(monkeypatch):
    monkeypatch.setattr(verifier, "_post", lambda *a, **k: {"answers": {"h": {"noul": 0.83}}})
    c = verifier.audit(res("təsdiqləndi"), "d", KPI, {}).causes[0]
    assert c.status == "təsdiqləndi" and c.audit == 0.83 and not c.audit_disagrees

def test_api_down_leaves_result(monkeypatch):
    def boom(*a, **k): raise OSError("down")
    monkeypatch.setattr(verifier, "_post", boom)
    c = verifier.audit(res("təsdiqləndi"), "d", KPI, {}).causes[0]
    assert c.audit is None and c.status == "təsdiqləndi"

def test_rejected_cause_not_audited(monkeypatch):
    def boom(*a, **k): raise AssertionError("_post called")
    monkeypatch.setattr(verifier, "_post", boom)
    c = verifier.audit(res("rədd edildi"), "d", KPI, {}).causes[0]
    assert c.audit is None and c.status == "rədd edildi"
