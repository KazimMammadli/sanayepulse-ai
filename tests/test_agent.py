import json

import agent
from llm import LLMError

GOOD = {"what_happened": "OEE düşdü", "checklist": ["Bıçağı yoxla"], "responsible": "Texniki xidmət",
        "priority": "Təcili",
        "causes": [{"title": "Kəsici", "reasoning": "təkrar dayanma", "evidence_ids": ["EVT-1", "EVT-999"],
                    "status": "təsdiqləndi"}]}


def msg(content):
    return {"role": "assistant", "content": content}


def tool_msg(name, args):
    return {"role": "assistant", "content": None, "tool_calls": [
        {"id": "c1", "type": "function", "function": {"name": name, "arguments": json.dumps(args)}}]}


def test_verify_evidence_drops_unseen():
    r = agent.Result(**{**GOOD, "causes": GOOD["causes"] + [
        {"title": "x", "reasoning": "y", "evidence_ids": ["EVT-999"], "status": "təsdiqləndi"},
        {"title": "z", "reasoning": "y", "evidence_ids": [], "status": "rədd edildi"}]})
    v = agent.verify_evidence(r, {"EVT-1"})
    assert v.causes[0].evidence_ids == ["EVT-1"] and v.causes[0].status == "təsdiqləndi"
    assert v.causes[1].evidence_ids == [] and v.causes[1].status == "ehtimal"
    assert v.causes[2].status == "rədd edildi"


def test_verify_normalises_hyphens():
    r = agent.Result(**{**GOOD, "causes": [{**GOOD["causes"][0], "evidence_ids": ["EVT\u20111"]}]})
    assert agent.verify_evidence(r, {"EVT-1"}).causes[0].evidence_ids == ["EVT-1"]


def test_loop_runs_tool_then_final(monkeypatch, tmp_path):
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    seq = [tool_msg("get_downtime_events", {"date": "2025-10-15"}), msg("hazır")]

    def fake(messages, tools=None, response_format=None, timeout=30):
        return msg(json.dumps(GOOD)) if response_format else seq.pop(0)
    monkeypatch.setattr(agent, "chat", fake)
    steps = list(agent.investigate("2025-10-15"))
    assert [s["type"] for s in steps] == ["tool_call", "tool_result", "tool_call", "tool_result", "final"]
    assert "hadisə" in steps[1]["summary"]
    assert "EVT-999" not in steps[4]["result"]["causes"][0]["evidence_ids"]
    assert (tmp_path / "2025-10-15.json").exists()


def test_bad_json_falls_back_then_errors(monkeypatch, tmp_path):
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    calls = []

    def fake(messages, tools=None, response_format=None, timeout=30):
        calls.append(response_format)
        return msg("bu json deyil")
    monkeypatch.setattr(agent, "chat", fake)
    steps = list(agent.investigate("2025-10-15"))
    assert steps[-1]["type"] == "error"
    assert [c["type"] for c in calls if c] == ["json_schema", "json_object"]


def test_llm_error_uses_cache(monkeypatch, tmp_path):
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    saved = [{"type": "tool_call", "name": "a", "args": {}}, {"type": "final", "result": GOOD}]
    (tmp_path / "2025-10-15.json").write_text(json.dumps(saved))

    def boom(*a, **k):
        raise LLMError("x")
    monkeypatch.setattr(agent, "chat", boom)
    steps = list(agent.investigate("2025-10-15"))
    assert len(steps) == 2 and all(s["cached"] for s in steps)
    monkeypatch.setattr(agent, "CACHE", tmp_path / "none")
    assert list(agent.investigate("2025-10-15"))[-1]["type"] == "error"


def test_chat_answer_returns_text(monkeypatch, tmp_path):
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    seq = [tool_msg("get_downtime_events", {"date": "2025-10-15"}), msg("Bəli, EVT\u2011159 və EVT-99999 bax.")]
    monkeypatch.setattr(agent, "chat", lambda *a, **k: seq.pop(0))
    steps = list(agent.chat_answer("2025-10-15", "Sual?", []))
    a = steps[-1]
    assert a["type"] == "answer" and a["evidence_ids"] == ["EVT-159"] and "Bəli" in a["text"] and "EVT-99999" not in a["evidence_ids"]


def test_chat_answer_empty_text_falls_back(monkeypatch, tmp_path):
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    monkeypatch.setattr(agent, "chat", lambda *a, **k: msg(""))
    a = list(agent.chat_answer("2025-10-15", "Sual?", []))[-1]
    assert a["type"] == "answer" and a["text"] == "Cavab hazırlana bilmədi, bir az sonra yenidən cəhd edin."


def test_chat_answer_tool_rounds_capped(monkeypatch, tmp_path):
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    calls = []
    monkeypatch.setattr(agent, "chat", lambda *a, **k: calls.append(1) or tool_msg("get_downtime_events", {"date": "2025-10-15"}))
    a = list(agent.chat_answer("2025-10-15", "Sual?", []))[-1]
    assert len(calls) == agent.CHAT_ROUNDS + 1 <= 3 and a["type"] == "answer" and a["text"]


def test_final_does_not_retry_on_deadline(monkeypatch, tmp_path):
    monkeypatch.setattr(agent, "CACHE", tmp_path / "none")
    calls = []

    def fake(messages, tools=None, response_format=None, timeout=30):
        if response_format:
            calls.append(1)
            raise LLMError("deadline exceeded")
        return msg("hazır")
    monkeypatch.setattr(agent, "chat", fake)
    assert list(agent.investigate("2025-10-15"))[-1]["type"] == "error" and len(calls) == 1


def test_brief_without_llm_keeps_alerts(monkeypatch):
    def boom(*a, **k):
        raise LLMError("x")
    monkeypatch.setattr(agent, "chat", boom)
    b = agent.morning_brief("2025-10-16")
    assert b["text"] is None and b["as_of"] == "2025-10-16"
    assert any(a["date"] == "2025-10-15" for a in b["alerts"])


def test_brief_facts_for_crash_day(monkeypatch):
    monkeypatch.setattr(agent, "chat", lambda *a, **k: (_ for _ in ()).throw(LLMError("x")))
    f = agent.morning_brief("2025-10-15")["facts"]
    assert f["red_day"] is True and f["weakest_component"] in ("Mövcudluq", "Performans", "Keyfiyyət")
    assert f["oee"] < f["baseline_oee"]
    assert len(f["top_stops"]) == 2 and f["top_stops"][0]["minutes"] >= f["top_stops"][1]["minutes"]
    assert all({"location", "minutes", "note_az"} <= set(s) for s in f["top_stops"])
    assert all({"date", "location", "lead_days"} <= set(s) for s in f["signals"])
    assert "277 dəq" in f["stops_line"] and "276" not in f["stops_line"]  # whole minutes, like the evidence rows


def test_what_happened_has_no_unplanned(monkeypatch, tmp_path):
    monkeypatch.setattr(agent, "CACHE", tmp_path)
    good = {**GOOD, "what_happened": "unplanned dayanma"}
    monkeypatch.setattr(agent, "chat", lambda m, tools=None, response_format=None, timeout=30: msg(json.dumps(good)))
    assert list(agent.investigate("2025-10-15"))[-1]["result"]["what_happened"] == "plansız dayanma"


def test_brief_lines_preformatted(monkeypatch):
    monkeypatch.setattr(agent, "chat", lambda *a, **k: (_ for _ in ()).throw(LLMError("x")))
    f = agent.morning_brief("2025-10-16")["facts"]
    assert f["oee_line"] == "OEE 34.3% (normal 65.7%, \u221231.4 p.p.)"
    assert f["day_line"] == "Qırmızı gün: bəli"
    assert "Kəsici: diqqət siqnalı 2025-10-14" in f["signal_lines"][0] and "× çox" in f["signal_lines"][0] and "proqnoz" not in f["signal_lines"][0]


def test_plain_strips_markdown_and_keys():
    s = "**what_happened:** CUTTER dayandı.\n**evidence_ids:** EVT-159 göstərir."
    assert agent._plain(s) == "CUTTER dayandı. EVT-159 göstərir."


def test_brief_facts_translated():
    f = agent.morning_brief("2025-10-16")["facts"]
    assert f["weakest_component"] == "Mövcudluq" and f["stops_line"].startswith("Ən böyük plansız")


def test_clean_prose():
    s = "Kəsici dayandı (EVT-080, EVT-084), unplanned Availability‑ni azaltdı. EVT-081 və find_recurring_signals gördü."
    out = agent._clean(s)
    assert "EVT" not in out and "find_" not in out and "Availability" not in out and "unplanned" not in out
    assert out.startswith("Kəsici dayandı, plansız Mövcudluq azaltdı.")
    assert agent._clean("düşdү") == "düşdü"  # Cyrillic ү


def test_prompt_separates_outputs():
    assert "səbəb və tövsiyə YOXDUR" in agent.SYSTEM and "heç bir mətn sahəsində" in agent.SYSTEM
    assert "checklist 3-5 konkret YOXLAMA" in agent.SYSTEM and "checklist-ə yazma" in agent.SYSTEM  # checks only
