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


def audit(result, evidence: str):
    r = result.model_copy(deep=True)
    with ThreadPoolExecutor(max(1, len(r.causes))) as ex:
        scores = list(ex.map(lambda c: score_claim(c.title + ". " + c.reasoning, evidence[:6000], timeout=4), r.causes))
    for c, s in zip(r.causes, scores):
        c.audit = s
        if c.status == "təsdiqləndi" and s is not None and s < 0.5:
            c.status, c.audit_disagrees = "ehtimal", True
    return r
