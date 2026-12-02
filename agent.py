import json, re, time
from pathlib import Path
from typing import Iterator, Literal

import pandas as pd
from pydantic import BaseModel, ValidationError

from detect import lead_time_days, load_events, load_oee, red_days, signal_onsets
from verifier import audit
from llm import LLMError, chat
from tools import TOOL_SPECS, run_tool

CACHE = Path("cache")
MAX_ROUNDS = 4
CHAT_ROUNDS = 2  # chat is interactive: at most CHAT_ROUNDS + 1 LLM calls
NO_ANSWER = "Cavab hazırlana bilmədi, bir az sonra yenidən cəhd edin."
DELAYS = {"tool_call": 0.7, "tool_result": 0.5, "audit": 0.9, "final": 0.6}  # replay pacing, seconds
COMP = {"Availability": "Mövcudluq", "Performance": "Performans", "Quality": "Keyfiyyət"}
SYSTEM = (
    "Sən zavodun OEE göstəricisinin niyə düşdüyünü araşdıran analitiksən. Yalnız oxumaq üçün alətlərin var. "
    "Özün qərar ver hansı aləti çağırasan. Ən azı iki hipotez qur və ən azı birini alətlə yoxlayıb rədd et. "
    "Rəqəm hesablamırsan, rəqəmləri yalnız alət nəticələrindən götür. `note_az` sahəsini işlət, tərcümə etmə. "
    "Planlı dayanmalar (`type`) səbəb deyil, kontekstdir. Sübut identifikatorlarını (EVT-...) yalnız evidence_ids sahəsində göstər, heç bir mətn sahəsində (what_happened, title, reasoning) EVT- yazma; avadanlıq adlarını alət nəticəsindəki kimi (Azərbaycanca) yaz. "
    "Yekun nəticədə checklist 3-5 konkret fiziki iş olsun, adlı avadanlıq üzərində, hər biri rol ilə başlasın, məsələn «Mexanik: CUTTER konveyerinin podşipniklərini və gərginliyini yoxla»; analiz və ya monitorinq tapşırığı yazma. responsible zavod rolu olsun: Mexanik, Elektrik-avtomatika, Texnoloq, Növbə rəisi və ya Təchizat. erkən siqnal alətı həmin günə qədər erkən siqnal tarixləri və ya təkrarlanan dayanmalar göstərirsə, onları «diqqət siqnalı» kimi what_happened-də və ya təsdiqlənmiş səbəbin izahında qeyd et (tarixi və təkrar sayını alətdən götür). Üç çıxış üst-üstə düşməsin: what_happened yalnız günün faktlarıdır (hansı göstərici normaldan nə qədər düşüb, ən böyük dayanma harada və neçə dəqiqə), səbəb və tövsiyə YOXDUR, ən çox 2 qısa cümlə; səbəbin reasoning sahəsi yalnız niyə (sübuta əsaslanan izah), hərəkət tövsiyəsi YOXDUR; checklist yalnız işlərdir. what_happened ən çox ~45 söz, ingilis sözü olmadan; heç bir mətndə (reasoning daxil) alət adı (get_..., find_..., compare_...) yazma; komponentləri Mövcudluq, Performans, Keyfiyyət adlandır (Availability/Performance/Quality yazma); təfərrüatı səbəbin reasoning sahəsinə yaz. «unplanned» əvəzinə «plansız» yaz. Bütün cavab təbii Azərbaycan dilində olsun. Məlumat çatışmırsa, bunu açıq de.")


class Cause(BaseModel):
    title: str
    reasoning: str
    evidence_ids: list[str]
    status: Literal["təsdiqləndi", "rədd edildi", "ehtimal"]
    audit: float | None = None
    audit_disagrees: bool = False


class Result(BaseModel):
    what_happened: str
    causes: list[Cause]
    checklist: list[str]
    responsible: str
    priority: Literal["Təcili", "Planlı", "Müşahidə"]


def _schema() -> dict:
    s = Result.model_json_schema()
    for k in ("audit", "audit_disagrees"):
        s["$defs"]["Cause"]["properties"].pop(k)
    return s


def verify_evidence(result: Result, seen_ids) -> Result:
    r = result.model_copy(deep=True)
    for c in r.causes:
        c.evidence_ids = [i for i in (re.sub("[\u2010-\u2015]", "-", x) for x in c.evidence_ids) if i in seen_ids]
        if not c.evidence_ids and c.status != "rədd edildi":
            c.status = "ehtimal"
    return r


def _clean(t: str) -> str:
    """Model ignores prose rules: strip EVT ids and tool names, map English KPI words."""
    t = re.sub(r"\s*\(\s*EVT-\d+(?:\s*(?:,|;|və)\s*EVT-\d+)*\s*\)", "", t)
    t = re.sub(r"\s*EVT-\d+", "", t)
    t = re.sub(r"\b(?:get|find|compare)_\w+", "", t)
    t = t.replace("\u04af", "ü")  # qwen emits Cyrillic ү
    t = re.sub(r"(?i)unplan\w*", "plansız", t)
    t = re.sub(r"(Availability|Performance|Quality)(?:[\u2010-\u2015-]\w+)?", lambda m: COMP[m[1]], t)
    return re.sub(r"\s+([,.;:])", r"\1", re.sub(r"[ \t]{2,}", " ", t)).strip()


def _summary(name: str, res: dict) -> str:
    if "error" in res:
        return "Alət xəta qaytardı"
    if name == "get_kpi":
        return f"{len(res['days'])} günün göstəriciləri"
    if name == "compare_with_baseline":
        return f"Ən zəif komponent: {COMP.get(res['weakest_component'], res['weakest_component'])}"
    ev = res["events"]
    if not ev:
        return "Hadisə tapılmadı"
    top = max(ev, key=lambda e: e["minutes"])
    return f"{len(ev)} hadisə, ən böyüyü {top['location'] or 'naməlum'} {top['minutes']} dəq"


def _tool_rounds(messages, seen: dict, rounds: int = MAX_ROUNDS) -> Iterator[dict]:
    """Run tool calls for up to `rounds`; returns the model's tool-free reply, or None if rounds ran out."""
    for _ in range(rounds):
        m = chat(messages, tools=TOOL_SPECS)
        calls = m.get("tool_calls")
        if not calls:
            return m
        messages.append(m)
        for c in calls:
            name, raw = c["function"]["name"], c["function"]["arguments"]
            try:
                args = json.loads(raw or "{}")
            except json.JSONDecodeError:
                args = {}
            yield {"type": "tool_call", "name": name, "args": args}
            res = run_tool(name, args)
            seen.update({e["id"]: e for e in res.get("events", [])})
            yield {"type": "tool_result", "name": name, "summary": _summary(name, res)}
            messages.append({"role": "tool", "tool_call_id": c["id"], "content": json.dumps(res, ensure_ascii=False)})


def _parse(m) -> Result | None:
    try:
        return Result.model_validate_json(m.get("content") or "")
    except ValidationError:
        return None


def _final(messages) -> Result | None:
    schema = _schema()
    ask = {"role": "user", "content": "İndi yekun nəticəni verilmiş sxemə uyğun JSON kimi ver."}
    try:
        r = _parse(chat(messages + [ask], response_format={
            "type": "json_schema", "json_schema": {"name": "result", "schema": schema}}))
    except LLMError as e:
        if "HTTP 400" not in str(e):
            raise
        r = None  # HTTP 400: schema mode unsupported
    if r:
        return r
    ask2 = {"role": "user", "content": "Yekun nəticəni yalnız bu sxemə uyğun JSON kimi ver:\n" + json.dumps(schema)}
    return _parse(chat(messages + [ask2], response_format={"type": "json_object"}))


def _replay(date: str) -> Iterator[dict]:
    f = CACHE / f"{date}.json"
    if f.exists():
        for s in json.loads(f.read_text()):
            yield {**s, "cached": True}
    else:
        yield {"type": "error", "message": "Qiymətləndirmə xidməti hazırda əlçatmazdır və bu tarix üçün saxlanmış nəticə yoxdur."}


def replay_cached(date: str) -> Iterator[dict] | None:
    """Cached run streamed as if live; None when no cache exists."""
    f = CACHE / f"{date}.json"
    if not f.exists():
        return None

    def gen():
        for s in json.loads(f.read_text()):
            time.sleep(DELAYS["audit" if s.get("name") == "HAL-X THX-02 audit" and s["type"] == "tool_call" else s["type"]])
            yield s
    return gen()


def investigate(date: str) -> Iterator[dict]:
    seen, steps = {}, []
    messages = [{"role": "system", "content": SYSTEM},
                {"role": "user", "content": f"{date} tarixində OEE niyə düşdü? Araşdır."}]
    try:
        for s in _tool_rounds(messages, seen):
            steps.append(s)
            yield s
        r = _final(messages)
    except LLMError:
        yield from _replay(date)
        return
    if r is None:
        yield {"type": "error", "message": "Model düzgün formatda cavab vermədi. Yenidən cəhd edin."}
        return
    r = verify_evidence(r, seen)
    r.what_happened = _clean(r.what_happened)
    for c in r.causes:
        c.title, c.reasoning = _clean(c.title), _clean(c.reasoning)
    r.checklist = [_clean(x) for x in r.checklist]
    yield {"type": "tool_call", "name": "HAL-X THX-02 audit", "args": {}}
    steps.append({"type": "tool_call", "name": "HAL-X THX-02 audit", "args": {}})
    r = audit(r, date, run_tool("compare_with_baseline", {"date": date}), seen)
    n = sum(c.audit_disagrees for c in r.causes)
    steps.append({"type": "tool_result", "name": "HAL-X THX-02 audit", "summary": f"{len(r.causes)} səbəb yoxlandı, {n} uyğunsuzluq"})
    yield steps[-1]
    final = {"type": "final", "result": r.model_dump()}
    steps.append(final)
    CACHE.mkdir(exist_ok=True)
    (CACHE / f"{date}.json").write_text(json.dumps(steps, ensure_ascii=False, indent=1))
    yield final


def _plain(text: str) -> str:
    text = text.replace("**", "").replace("__", "")
    text = re.sub(r"(?m)^\s*(?:[-*•]\s*)?(?:what_happened|evidence_ids|causes|checklist|responsible|priority|reasoning|title|status)\s*:\s*", "", text)
    return re.sub(r"[ \t]*\n+[ \t]*", " ", text).strip()


def chat_answer(date: str, question: str, history: list[dict]) -> Iterator[dict]:
    system = SYSTEM + f" İstifadəçi {date} tarixi haqqında soruşur. Cavab 2-4 cümlədən ibarət sadə Azərbaycan nəsri olsun: markdown, ulduz, siyahı, JSON və sahə adları (what_happened, evidence_ids və s.) olmasın."
    f = CACHE / f"{date}.json"
    if f.exists():
        fin = [s for s in json.loads(f.read_text()) if s["type"] == "final"]
        if fin:
            system += "\nBu günün əvvəlki araşdırma nəticəsi: " + json.dumps(fin[-1]["result"], ensure_ascii=False)
    messages = [{"role": "system", "content": system}, *history, {"role": "user", "content": question}]
    seen = {}
    try:
        m = yield from _tool_rounds(messages, seen, CHAT_ROUNDS)
        m = m or chat(messages + [{"role": "user", "content": "İndi tool çağırmadan cavabı yaz."}])
    except LLMError:
        yield {"type": "error", "message": "Cavab hazırda əlçatmazdır, bir az sonra yenidən cəhd edin."}
        return
    text = re.sub("[\u2010-\u2015]", "-", m.get("content") or "")  # model emits non-ASCII hyphens in ids
    ids = [i for i in dict.fromkeys(re.findall(r"EVT-\d+", text)) if i in seen]
    yield {"type": "answer", "text": _clean(_plain(text)) or NO_ANSWER, "evidence_ids": ids}


def morning_brief(as_of: str) -> dict:
    end = pd.Timestamp(as_of)
    lo = end - pd.Timedelta(days=6)
    oee, ev = load_oee(), load_events()
    on = signal_onsets(ev, oee)
    alerts = []
    for _, r in red_days(oee).iterrows():
        if lo <= r.date <= end:
            leads = {l: lead_time_days(on, l, r.date) for l in on.location.unique()}
            alerts.append({"kind": "red_day", "date": r.date.strftime("%Y-%m-%d"), "oee": round(float(r.OEE), 3),
                           "drop": round(float(r["drop"]), 3),
                           "erken_xeberdarliq_gun": [{"location": l, "days": d} for l, d in leads.items() if d is not None]})
    for _, r in on[(on.date >= lo) & (on.date <= end)].iterrows():
        alerts.append({"kind": "signal", "date": r.date.strftime("%Y-%m-%d"), "location": r.location, "last7": r.last7})
    alerts.sort(key=lambda a: a["date"])
    k = run_tool("compare_with_baseline", {"date": as_of})
    stops = [e for e in run_tool("get_downtime_events", {"date": as_of}).get("events", []) if e["type"] == "Unplanned"][:2]
    reds = red_days(oee).date
    sig = []
    for _, r in on[(on.date >= lo) & (on.date <= end)].iterrows():
        nxt = reds[(reds > r.date) & (reds <= end)]
        sig.append({"date": r.date.strftime("%Y-%m-%d"), "location": r.location,
                    "lead_days": int((nxt.min() - r.date).days) if len(nxt) else None,
                    "ratio": round(float(r.last7 / r.baseline_weekly), 1) if r.baseline_weekly > 0 else None})
    facts = {"red_day": bool((reds == end).any()), "oee": k["today"]["OEE"], "baseline_oee": k["baseline_median_10d"]["OEE"],
             "weakest_component": {"Availability": "Mövcudluq", "Performance": "Performans", "Quality": "Keyfiyyət"}[k["weakest_component"]],
             "top_stops": [{"location": e["location"], "minutes": e["minutes"], "note_az": e["note_az"]} for e in stops],
             "signals": sig}
    d = (facts["oee"] - facts["baseline_oee"]) * 100
    facts["oee_line"] = f"OEE {facts['oee'] * 100:.1f}% (normal {facts['baseline_oee'] * 100:.1f}%, {d:+.1f} p.p.)".replace("-", "−")
    facts["stops_line"] = "Ən böyük plansız dayanmalar: " + "; ".join(
        f"{e['location']} {e['minutes']} dəq ({e['note_az']})" for e in facts["top_stops"])
    facts["day_line"] = "Qırmızı gün: bəli" if facts["red_day"] else "Qırmızı gün: xeyr"
    facts["signal_lines"] = [f"{s['location']}: diqqət siqnalı {s['date']}" + (
        f" (son 7 gündə kiçik dayanmalar normadan {s['ratio']}× çox)" if s["ratio"] else "") + (
        f"; sonra qırmızı gün: {(pd.Timestamp(s['date']) + pd.Timedelta(days=s['lead_days'])).strftime('%Y-%m-%d')}"
        if s["lead_days"] is not None else "") for s in sig]
    out = {"as_of": as_of, "alerts": alerts, "facts": facts, "text": None}
    prompt = ("Zavod rəhbəri üçün səhər xülasəsi yaz (ümumi vəziyyətin qısa icmalı, kök səbəb analizi yox): 3-5 qısa Azərbaycan dilində ayrı bənd, hər biri ayrı sətirdə «- » ilə: "
              "1) oee_line və day_line-ı olduğu kimi köçür; 2) ən zəif komponenti (weakest_component) yaz; 3) stops_line-ı köçür; "
              "4) signal_lines sətirlərini olduğu kimi köçür; «proqnoz», «qəza riski», «erkən xəbərdarlıq» sözlərini işlətmə; "
              "5) bir konkret fiziki iş, rolla başlasın (Mexanik, Elektrik-avtomatika, Texnoloq və ya Növbə rəisi), adlı avadanlıq üzərində, "
              "dayanma qeydlərinə əsaslanaraq, məsələn «Mexanik: HACKING STATION-də soba çıxışı konveyerinin itələyicisini yoxla»; analiz/plan yazma. "
              "Rəqəmləri yalnız bu hazır sətirlərdən köçür, heç vaxt hesablama və ya yenidən ifadə etmə; faizlər % ilə qalsın. "
              "İngilis sözləri, meta cümlələr və sahə adları yazma.\n" + json.dumps(facts, ensure_ascii=False))
    try:
        out["text"] = chat([{"role": "user", "content": prompt}]).get("content")
    except LLMError:
        pass
    return out
