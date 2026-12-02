from detect import load_oee, load_events, red_days, signal_onsets, lead_time_days
import pandas as pd

def test_load_oee_shape():
    o = load_oee()
    assert len(o) == 62
    assert o.loc[o.OEE.idxmin(), "date"] == pd.Timestamp("2025-10-15")

def test_load_events_ids_and_empty_notes():
    e = load_events()
    assert e.id.iloc[0] == "EVT-001" and e.id.is_unique
    assert not e.note.isin(["-"]).any() and not e.location.isin(["-"]).any()
    assert e.note.notna().all()

def test_red_days_exact():
    got = sorted(red_days(load_oee()).date.dt.strftime("%Y-%m-%d"))
    assert got == ["2025-09-30", "2025-10-03", "2025-10-09", "2025-10-14",
                   "2025-10-15", "2025-10-16", "2025-12-01"]

def test_signal_onsets_cutter_and_noise():
    on = signal_onsets(load_events(), load_oee())
    assert len(on) == 15
    cutter = on[on.location == "CUTTER"].date.dt.strftime("%Y-%m-%d").tolist()
    assert "2025-10-09" in cutter
    assert "" not in set(on.location)
    assert on.date.min() >= pd.Timestamp("2025-10-06")  # 14-day warm-up

def test_lead_time_cutter():
    on = signal_onsets(load_events(), load_oee())
    assert lead_time_days(on, "CUTTER", pd.Timestamp("2025-10-15")) == 6
    assert lead_time_days(on, "KILN", pd.Timestamp("2025-10-15")) is None

def test_note_az_mapped_by_note(tmp_path, monkeypatch):
    import detect
    p = tmp_path / "n.csv"
    p.write_text("note,note_az\nWIRE FAILURE,Məftil nasazlığı\n", encoding="utf-8-sig")
    monkeypatch.setattr(detect, "NOTES_AZ", str(p))
    detect.load_events.cache_clear()
    try:
        e = detect.load_events()
        assert (e[e.note == "WIRE FAILURE"].note_az == "Məftil nasazlığı").all()
        other = e[(e.note != "WIRE FAILURE") & (e.note != "")]
        assert (other.note_az == other.note).all()
        assert (e[e.note == ""].note_az == "").all()
    finally:
        detect.load_events.cache_clear()
