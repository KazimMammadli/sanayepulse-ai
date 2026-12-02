import os
from functools import cache

import pandas as pd

OEE_CSV, EVT_CSV, NOTES_AZ = "data/OEEdataset.csv", "data/DowntimeDataset.csv", "data/notes_az.csv"


@cache
def load_oee():
    d = pd.read_csv(OEE_CSV, encoding="utf-8-sig")
    d.columns = d.columns.str.strip()
    d = d.dropna(subset=["OEE"])
    out = pd.DataFrame({
        "date": pd.to_datetime(d.shiftDate, format="%m/%d/%y"),
        **{c: d[c] for c in ["OEE", "Availability", "Performance", "Quality"]},
        "ideal_qty": d["Sumof idealProductionQuantity"], "good_qty": d["Sum of goodQty"],
        "planned_stop_min": (d["Sum of plannedStopsTimeSec"] / 60).round(1),
        "unplanned_stop_min": (d["Sum of unplannedStopsTimeSec"] / 60).round(1),
    })
    return out.sort_values("date").reset_index(drop=True)


LOCATION_AZ = {
    "CUTTER": "Kəsici", "HACKING STATION": "Kərpic yığma stansiyası", "EXTRUDER PRESS": "Ekstruder pres",
    "DRYER": "Qurutma kamerası", "KILN": "Soba", "HYDRAULIC ELEVATOR (LOADING)": "Hidravlik lift (yükləmə)",
    "HYDRAULIC ELEVATOR (UNLOADING)": "Hidravlik lift (boşaltma)", "SILO": "Silos", "PACKAGING": "Qablaşdırma",
    "LINE 52": "Xətt 52", "ROBOT (HACKING STATION)": "Robot (yığma stansiyası)", "ROBOT (EXTRUDER PRESS)": "Robot (ekstruder)",
    "PAN MILL": "Diskli dəyirman", "ROLLER MILL A": "Valslı dəyirman A", "ROLLER MILL B": "Valslı dəyirman B",
    "ROLLER MILL C": "Valslı dəyirman C", "CONVAYOR BELTS": "Konveyer lentləri", "BOX FEEDERS": "Qutu qidalandırıcıları",
    "SCREEN FEEDER": "Ələkli qidalandırıcı", "MIDDLE RACK TRANSPORTER": "Orta rəf daşıyıcısı",
    "EMPTY RACK TRANSPORTER": "Boş rəf daşıyıcısı",
}


@cache
def load_events():
    d = pd.read_csv(EVT_CSV, encoding="utf-8-sig", dtype=str)
    d.columns = d.columns.str.strip()
    d = d.apply(lambda s: s.str.strip()).dropna(subset=["Date"])
    d = d[d.Date != ""].reset_index(drop=True)
    clean = lambda s: s.fillna("").replace("-", "")
    e = pd.DataFrame({
        "id": [f"EVT-{i + 1:03d}" for i in range(len(d))],
        "date": pd.to_datetime(d.Date, format="%m/%d/%y"),
        "product": d.Productcode, "group": d.StopGroup, "stop": d.Stop, "type": d.StopType,
        "location_orig": clean(d.StopLocation), "note": clean(d.ExtraText),
        "start": pd.to_datetime(d.StopStartTime), "end": pd.to_datetime(d.StopEndTime),
        "minutes": d["StopDuration(min)"].astype(float),
    })
    e["location"] = e.location_orig.map(LOCATION_AZ).fillna(e.location_orig)
    e["note_az"] = e.note
    if os.path.exists(NOTES_AZ):
        az = pd.read_csv(NOTES_AZ, encoding="utf-8-sig", dtype=str).set_index("note").note_az
        e["note_az"] = e.note.map(az).fillna(e.note)
    return e


def red_days(oee):
    o = oee.sort_values("date").copy()
    o["baseline"] = o.OEE.shift(1).rolling(10, min_periods=5).median()
    o["drop"] = o.baseline - o.OEE
    return o[o["drop"] >= 0.20]


def signal_onsets(events, oee):
    first = oee.date.min()
    days = oee.date.sort_values().tolist()
    un = events[(events.type == "Unplanned") & (events.location != "")]
    rows = []
    for loc, g in un.groupby("location"):
        dates = g.date
        prev = False
        for d in days:
            sig, last7, base = False, 0, 0.0
            if (d - first).days >= 14:
                last7 = ((dates > d - pd.Timedelta(days=7)) & (dates <= d)).sum()
                lo, hi = max(d - pd.Timedelta(days=35), first), d - pd.Timedelta(days=7)
                base = ((dates >= lo) & (dates <= hi)).sum() / max(1, (hi - lo).days / 7)
                sig = last7 >= 5 and last7 >= 2 * base
            if sig and not prev:
                rows.append({"date": d, "location": loc, "last7": int(last7), "baseline_weekly": base})
            prev = sig
    return pd.DataFrame(rows, columns=["date", "location", "last7", "baseline_weekly"])


def onset_ratio(r):
    """Last 7 days vs the location's usual weekly count; None when it had no baseline."""
    return round(float(r.last7 / r.baseline_weekly), 1) if r.baseline_weekly > 0 else None


def lead_time_days(onsets, location, red_date, lookback=14):
    o = onsets[(onsets.location == location) & (onsets.date >= red_date - pd.Timedelta(days=lookback))
               & (onsets.date < red_date)]
    return None if o.empty else (red_date - o.date.min()).days
