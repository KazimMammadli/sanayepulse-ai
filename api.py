import json

import pandas as pd
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

import agent
from detect import lead_time_days, load_events, load_oee, onset_ratio, red_days, signal_onsets
from tools import _lost, baseline

SOURCE = "Data: P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd — zenodo.org/records/17855209 (CC BY 4.0)"
ERR = {"type": "error", "message": "Gözlənilməz xəta baş verdi. Yenidən cəhd edin."}

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000"], allow_methods=["*"], allow_headers=["*"])


def _sse(steps):
    def gen():
        try:
            for s in steps:
                yield f"data: {json.dumps(s, ensure_ascii=False, default=str)}\n\n"
        except Exception:
            yield f"data: {json.dumps(ERR, ensure_ascii=False)}\n\n"
        yield "event: end\ndata: {}\n\n"
    return StreamingResponse(gen(), media_type="text/event-stream")


def _lead(r, ev, on):
    un = ev[(ev.type == "Unplanned") & (ev.location != "") & (ev.date == r.date)]
    if un.empty:
        return None
    loc = un.groupby("location").minutes.sum().idxmax()
    d = lead_time_days(on, loc, r.date)
    if d is None:
        return None
    day = r.date - pd.Timedelta(days=d)
    o = on[(on.location == loc) & (on.date == day)].iloc[0]
    return {"days": d, "location": loc, "date": day.strftime("%Y-%m-%d"), "ratio": onset_ratio(o)}


@app.get("/api/overview")
def overview():
    oee, ev = load_oee(), load_events()
    red, on = red_days(oee), signal_onsets(ev, oee)
    reds = set(red.date)
    days = []
    for i, o in oee.iterrows():
        d = {"date": o.date.strftime("%Y-%m-%d"), **{k: round(float(o[k]), 3) for k in ["OEE", "Availability", "Performance", "Quality"]},
             "lost_bricks": _lost(o), "normal": baseline(oee, i) if i else None, "red": o.date in reds}
        if d["red"]:
            d["lead"] = _lead(o, ev, on)
        days.append(d)
    return {"days": days, "red_days": [d["date"] for d in days if d["red"]],
            "onsets": [{"date": r.date.strftime("%Y-%m-%d"), "location": r.location, "last7": int(r.last7), "ratio": onset_ratio(r)} for _, r in on.iterrows()],
            "source": SOURCE}


@app.get("/api/investigate")
def investigate(date: str, mode: str = "replay"):
    return _sse((mode == "replay" and agent.replay_cached(date)) or agent.investigate(date))


class ChatIn(BaseModel):
    date: str
    question: str
    history: list[dict] = []


@app.post("/api/chat")
def chat(b: ChatIn):
    return _sse(agent.chat_answer(b.date, b.question, b.history))


@app.get("/api/brief")
def brief(as_of: str | None = None):
    try:
        return agent.morning_brief(as_of or "2025-10-16")
    except Exception:
        return {"as_of": as_of, "alerts": [], "text": None}


@app.get("/api/events")
def events(ids: str = ""):
    want = [i for i in ids.split(",") if i]
    e = load_events()
    e = e[e.id.isin(want)]
    return {"events": [{"id": r.id, "location": r.location, "minutes": round(float(r.minutes), 1), "note": r.note,
                        "note_az": r.note_az, "type": r.type, "stop": r.stop} for _, r in e.iterrows()]}
