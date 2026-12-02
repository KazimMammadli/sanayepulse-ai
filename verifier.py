import json
from concurrent.futures import ThreadPoolExecutor

import requests

URL = "https://api.hal-x.ai/v1/systemone"
PREFIX = "Does the evidence support this statement? "


def _post(body: dict, timeout: float) -> dict:
    r = requests.post(URL, json=body, headers={"User-Agent": "sanayepulse/1.0"}, timeout=timeout)
    r.raise_for_status()
    return r.json()


def score_claim(claim: str, evidence: str, timeout: float = 8, prefix: str = PREFIX) -> float | None:
    body = {"model": "thx-02", "state": evidence, "questions": {"h": {"type": "noul", "question": prefix + claim}}}
    try:
        return float(_post(body, timeout)["answers"]["h"]["noul"])
    except Exception:
        return None


def _facts(date: str, kpi: dict, c, events: dict) -> str:
    t, b = kpi["today"], kpi["baseline_median_10d"]
    head = (f"Date {date}. OEE {t['OEE']} vs baseline {b['OEE']}; Availability {t['Availability']} vs {b['Availability']}; "
            f"unplanned stops {t['unplanned_stop_min']} min vs {b['unplanned_stop_min']}.")
    ev = [events[i] for i in c.evidence_ids if i in events]
    return "\n".join([head] + [f"{e['id']}: {e['location']} {e['stop']} {e['minutes']} min {e['note_az']}" for e in ev])


def audit(result, date: str, kpi: dict, events: dict):
    """Badge only: sets audit score; flags (never downgrades) confirmed causes scoring < 0.5."""
    r = result.model_copy(deep=True)
    if "today" not in kpi:  # calm/unknown day: no baseline facts
        return r
    with ThreadPoolExecutor(max(1, len(r.causes))) as ex:
        scores = list(ex.map(lambda c: None if c.status == "rədd edildi" else score_claim(c.title, _facts(date, kpi, c, events), timeout=4), r.causes))
    for c, s in zip(r.causes, scores):
        c.audit = s
        c.audit_disagrees = c.status == "təsdiqləndi" and s is not None and s < 0.5
    return r
