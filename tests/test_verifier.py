import pytest

import verifier
from agent import Result

def res(status):
    return Result(what_happened="x", checklist=["a"], responsible="Mexanik", priority="Təcili",
                  causes=[{"title": "T", "reasoning": "R", "evidence_ids": ["EVT-1"], "status": status}])

def test_downgrades_on_disagreement(monkeypatch):
    monkeypatch.setattr(verifier, "_post", lambda *a, **k: {"answers": {"h": {"noul": 0.2}}})
    c = verifier.audit(res("təsdiqləndi"), "ev").causes[0]
    assert c.status == "ehtimal" and c.audit_disagrees and c.audit == 0.2

def test_keeps_on_agreement(monkeypatch):
    monkeypatch.setattr(verifier, "_post", lambda *a, **k: {"answers": {"h": {"noul": 0.83}}})
    c = verifier.audit(res("təsdiqləndi"), "ev").causes[0]
    assert c.status == "təsdiqləndi" and c.audit == 0.83 and not c.audit_disagrees

def test_api_down_leaves_result(monkeypatch):
    def boom(*a, **k): raise OSError("down")
    monkeypatch.setattr(verifier, "_post", boom)
    c = verifier.audit(res("təsdiqləndi"), "ev").causes[0]
    assert c.audit is None and c.status == "təsdiqləndi"

def test_rejected_cause_not_upgraded(monkeypatch):
    monkeypatch.setattr(verifier, "_post", lambda *a, **k: {"answers": {"h": {"noul": 0.9}}})
    assert verifier.audit(res("rədd edildi"), "ev").causes[0].status == "rədd edildi"
