import pandas as pd

from detect import load_oee, load_events, signal_onsets, LOCATION_AZ

KPIS = ["OEE", "Availability", "Performance", "Quality"]
MAX_EVT = 25


def _lost(o):
    # units missing vs 100% OEE over planned time
    return round(float(o.good_qty * (1 - o.OEE) / o.OEE)) if o.OEE > 0 else None


def _day(o):
    r = {k: round(float(o[k]), 3) for k in KPIS}
    r["unplanned_stop_min"] = round(float(o["unplanned_stop_min"]), 1)
    r["lost_bricks"] = _lost(o)
    return r


def _evts(e):
    cols = ["id", "location", "group", "stop", "type", "note", "note_az", "minutes"]
    out = e[cols].to_dict("records")
    for r, s in zip(out, e.start):
        r["minutes"] = round(r["minutes"], 1)
        r["start"] = s.strftime("%Y-%m-%d %H:%M")
    return out


def get_kpi(start_date, end_date):
    o = load_oee()
    o = o[(o.date >= start_date) & (o.date <= end_date)].tail(15)
    return {"days": [{"date": r.date.strftime("%Y-%m-%d"), **_day(r)} for _, r in o.iterrows()]}


def baseline(o, i):
    """Median of the 10 days before row i (the day's "normal")."""
    prev = o.iloc[max(0, i - 10):i]
    base = {k: round(float(prev[k].median()), 3) for k in KPIS}
    base["unplanned_stop_min"] = round(float(prev.unplanned_stop_min.median()), 1)
    base["lost_bricks"] = round(float(prev.apply(_lost, axis=1).median()))
    return base


def compare_with_baseline(date):
    o = load_oee().reset_index(drop=True)
    i = o.index[o.date == date]
    if i.empty:
        raise ValueError("no OEE data for this date")
    i = i[0]
    today = _day(o.loc[i])
    base = baseline(o, i)
    weakest = max(KPIS[1:], key=lambda k: base[k] - today[k])
    return {"date": date, "today": today, "baseline_median_10d": base, "weakest_component": weakest}


def _key(x):
    return str(x).strip().casefold().replace("i̇", "i")


def _canon(location):
    """Map whatever the LLM wrote (any case, spaces, original English name) to the Azerbaijani location name."""
    k = _key(location)
    for en, az in LOCATION_AZ.items():
        if k in (_key(en), _key(az)):
            return az
    return str(location).strip()


def get_downtime_events(date, location=None):
    e = load_events()
    e = e[(e.date == date) & (e.type != "Planned - Not included in OEE")]
    if location:
        e = e[e.location == _canon(location)]
    un = e[e.type == "Unplanned"].minutes.sum()
    return {"events": _evts(e.sort_values("minutes", ascending=False).head(MAX_EVT)),
            "total_unplanned_min": round(float(un), 1),
            "total_planned_in_oee_min": round(float(e.minutes.sum() - un), 1)}


def find_recurring_signals(location, before_date, days=14):
    location = _canon(location)
    e = load_events()
    b = pd.Timestamp(before_date)
    lo = b - pd.Timedelta(days=days)
    e = e[(e.type == "Unplanned") & (e.location == location) & (e.date >= lo) & (e.date < b)]
    on = signal_onsets(load_events(), load_oee())
    on = on[(on.location == location) & (on.date >= lo) & (on.date < b)]
    return {"location": location, "events": _evts(e.sort_values("start", ascending=False).head(MAX_EVT)),
            "count": len(e), "signal_onsets": on.date.dt.strftime("%Y-%m-%d").tolist()}


_D = {"type": "string", "description": "Tarix, YYYY-MM-DD formatında"}
_L = {"type": "string", "description": "Avadanlıq adı, məsələn Kəsici"}


def _spec(name, desc, props, req):
    return {"type": "function", "function": {"name": name, "description": desc,
            "parameters": {"type": "object", "properties": props, "required": req}}}


TOOL_SPECS = [
    _spec("get_kpi", "Verilən tarix aralığı üçün gündəlik OEE göstəriciləri (ən çox son 15 gün).",
          {"start_date": _D, "end_date": _D}, ["start_date", "end_date"]),
    _spec("compare_with_baseline", "Günün göstəricilərini əvvəlki 10 günün medianı ilə müqayisə edir və ən zəif komponenti göstərir.",
          {"date": _D}, ["date"]),
    _spec("get_downtime_events", "Günün planlaşdırılmamış və OEE-yə daxil planlı dayanmaları (dəqiqəyə görə azalan, ən çox 25).",
          {"date": _D, "location": _L}, ["date"]),
    _spec("find_recurring_signals", "Verilən tarixdən əvvəlki günlərdə avadanlıq yerində təkrarlanan dayanmalar və diqqət siqnalı tarixləri.",
          {"location": _L, "before_date": _D, "days": {"type": "integer", "description": "Neçə gün geriyə baxılsın, standart 14"}},
          ["location", "before_date"]),
]

_FUNCS = {f.__name__: f for f in (get_kpi, compare_with_baseline, get_downtime_events, find_recurring_signals)}


def run_tool(name, args):
    try:
        return _FUNCS[name](**args)
    except Exception as ex:
        return {"error": f"{type(ex).__name__}: {ex}"}
