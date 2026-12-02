from tools import TOOL_SPECS, run_tool, find_recurring_signals, get_downtime_events


def test_top_event_15_oct_and_planned_included():
    r = run_tool("get_downtime_events", {"date": "2025-10-15"})
    ev = r["events"]
    assert ev[0]["location"] == "Kəsici" and all(e["id"].startswith("EVT-") for e in ev)
    # data has Planned-Included events on 15 Oct; Not-included must be absent
    assert any(e["type"] == "Planned - Included in OEE" for e in ev)
    assert not any(e["type"] == "Planned - Not included in OEE" for e in ev)
    assert r["total_planned_in_oee_min"] > 0 and len(ev) <= 25


def test_weakest_component():
    assert run_tool("compare_with_baseline", {"date": "2025-10-15"})["weakest_component"] == "Availability"


def test_recurring_cutter():
    r = run_tool("find_recurring_signals", {"location": "Kəsici", "before_date": "2025-10-15"})
    assert r["count"] >= 5 and "2025-10-09" in r["signal_onsets"]


def test_calm_day_empty():
    r = run_tool("get_downtime_events", {"date": "2025-12-25"})
    assert r["events"] == [] and r["total_unplanned_min"] == 0


def test_errors_never_raise():
    assert "error" in run_tool("nope", {})
    assert "error" in run_tool("get_kpi", {"bad": 1})
    assert "error" in run_tool("compare_with_baseline", {"date": "2025-12-25"})


def test_kpi_clipped_and_lost_bricks():
    d = run_tool("get_kpi", {"start_date": "2025-09-01", "end_date": "2025-12-31"})["days"]
    assert len(d) == 15 and "lost_bricks" in d[0] and d[-1]["date"] == "2025-12-18"


def test_specs():
    assert {s["function"]["name"] for s in TOOL_SPECS} == {
        "get_kpi", "compare_with_baseline", "get_downtime_events", "find_recurring_signals"}


def test_lost_bricks_includes_availability_loss():
    from detect import load_oee
    r = run_tool("compare_with_baseline", {"date": "2025-10-15"})
    row = load_oee().set_index("date").loc["2025-10-15"]
    assert r["today"]["lost_bricks"] == round(row.good_qty * (1 - row.OEE) / row.OEE)
    assert r["today"]["lost_bricks"] > r["baseline_median_10d"]["lost_bricks"]


def test_location_matching_is_forgiving():
    # the LLM may write the name in any case, with spaces, or in the original English
    for name in ["Kəsici", "kəsici", "KƏSİCİ", " Kəsici ", "CUTTER", "cutter"]:
        assert find_recurring_signals(name, "2025-10-15")["count"] == 10, name
    assert get_downtime_events("2025-10-15", "cutter")["events"]
