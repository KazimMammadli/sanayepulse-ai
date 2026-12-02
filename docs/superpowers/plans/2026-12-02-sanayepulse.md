# SənayePulse AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Streamlit app that flags bad OEE days and early warning signals on real brick-plant data, then runs a Groq tool-calling agent that answers "Nə baş verdi? / Mümkün səbəb nədir? / Nəyi yoxlamaq lazımdır?" with evidence IDs.

**Architecture:** Pandas does every number (`detect.py`, `tools.py`). A small agent loop (`agent.py`) lets `openai/gpt-oss-120b` on Groq call read-only tools, then emits a schema-validated JSON report; Python drops evidence IDs it never returned. Greek operator notes are pre-translated once to `data/notes_az.csv` so the agent never translates live. Successful runs are cached to `cache/<date>.json` and replayed if the API fails.

**Tech Stack:** Python 3.11 (conda `aiml`), pandas, pydantic, streamlit 1.67, pytest, Groq OpenAI-compatible REST via stdlib `urllib` (no new deps).

**Spec:** `PLAN.md` (v2) + decisions from the 2 Dec session (Groq instead of Gemini, pre-translated notes, lead-time metric, HAL-X THX-02 as independent auditor (Task 4b)).

## Global Constraints

- Python: `~/miniforge3/envs/aiml/bin/python`; tests: `~/miniforge3/envs/aiml/bin/python -m pytest -q`; run: `~/miniforge3/envs/aiml/bin/streamlit run app.py`. All commands from `sanayepulse/`.
- `.env`: `LLM_API_KEYS=k1,k2,...` (5 Groq keys), `GROQ_MODEL=openai/gpt-oss-120b`. Endpoint `https://api.groq.com/openai/v1/chat/completions`. Send header `User-Agent: sanayepulse/1.0`.
- LLM never computes numbers (OEE, minutes, %). LLM never translates live. No `exec/eval`, no LLM-written code/SQL.
- All UI text, agent output, checklist: natural professional Azerbaijani.
- No auth, DB, Docker, React, LangChain/CrewAI. No AZN figures, no LLM confidence scores.
- Data: `data/OEEdataset.csv` (drop rows with empty OEE; date `%m/%d/%y`), `data/DowntimeDataset.csv` (strip column names and string cells; drop rows with empty `Date`). `*_afterLSS.csv` unused.
- Event IDs: `EVT-001`… in file row order after dropping empty rows.
- Source credit on UI footer and slides: "Data: P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd — zenodo.org/records/17855209 (CC BY 4.0)".
- Hard times: 16:00 feature freeze, 16:45 upload.

## Review Focus

1. Groq 429/timeout/network error during demo → rotate to next key; if all fail, replay `cache/<date>.json`; page never shows a traceback. (Task 2, Task 4)
2. LLM cites an `EVT-` ID it never received from a tool → ID silently dropped; a cause left with zero evidence gets status `"ehtimal"`. (Task 4)
3. LLM final output is not valid JSON for the schema → one retry, then a readable error box. (Task 4)
4. User picks a calm day with no unplanned events → tools return empty lists, not errors; agent says data is insufficient. (Task 3)
5. Notes that are `-`, blank or NaN, and location `-` → treated as empty; never translated or shown as evidence text. (Task 1, Task 2)

---

### Task 1: Data loading + detection (`detect.py`)

**Files:**
- Create: `detect.py`, `tests/test_detect.py`

**Interfaces:**
- Produces:
  - `load_oee() -> pd.DataFrame` — columns `date` (Timestamp), `OEE`, `Availability`, `Performance`, `Quality`, `planned_stop_min`, `unplanned_stop_min` (seconds/60, 1 decimal), sorted by `date`.
  - `load_events() -> pd.DataFrame` — columns `id`, `date`, `product`, `group`, `stop`, `type`, `location`, `note`, `start`, `end`, `minutes`. `note`/`location` are `""` when source is `-`/blank/NaN. Adds `note_az` from `data/notes_az.csv` if the file exists, else `note_az = note`.
  - `red_days(oee) -> pd.DataFrame` — rows of `oee` where `baseline - OEE >= 0.20`, `baseline` = median OEE of the previous 10 working days (`min_periods=5`); adds columns `baseline`, `drop`.
  - `signal_onsets(events, oee) -> pd.DataFrame` — columns `date`, `location`, `last7`, `baseline_weekly`. Rule below.
  - `lead_time_days(onsets, location, red_date, lookback=14) -> int | None`.
  - Both loaders are wrapped by `functools.cache` so tools and UI share one copy.

Early-signal rule (unplanned events only, per location, evaluated on each OEE working day `d`):
```
if (d - first_oee_date).days < 14: no signal
last7  = events in [d-7d, d)
lo, hi = max(d-35d, first_oee_date), d-7d
baseline_weekly = events in [lo, hi) / max(1, (hi-lo).days / 7)
signal = last7 >= 5 and last7 >= 2 * baseline_weekly
onset  = signal today and no signal on the previous working day
```
`lead_time_days` = days from the earliest onset at `location` within `[red_date - lookback, red_date)` to `red_date`.

- [ ] **Step 1: Write failing tests** (`tests/test_detect.py`)

```python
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
    assert len(on) == 14
    cutter = on[on.location == "CUTTER"].date.dt.strftime("%Y-%m-%d").tolist()
    assert "2025-10-10" in cutter
    assert on.date.min() >= pd.Timestamp("2025-10-06")  # 14-day warm-up

def test_lead_time_cutter():
    on = signal_onsets(load_events(), load_oee())
    assert lead_time_days(on, "CUTTER", pd.Timestamp("2025-10-15")) == 5
    assert lead_time_days(on, "KILN", pd.Timestamp("2025-10-15")) is None
```

- [ ] **Step 2: Run, expect FAIL** — `python -m pytest -q tests/test_detect.py` → `ModuleNotFoundError: detect`
- [ ] **Step 3: Implement `detect.py`** per the interfaces and rule above. Values 14 and 5 were calibrated on the data at 12:30; if a count is off by one, check the boundary (`<` vs `<=`) against the rule before changing the test.
- [ ] **Step 4: Run, expect PASS**
- [ ] **Step 5: Commit** — `git add detect.py tests/ && git commit -m "feat: data loading, red days, early signal onsets, lead time"`

---

### Task 2: Groq client + note translation (`llm.py`, `translate_notes.py`)

**Files:**
- Create: `llm.py`, `translate_notes.py`, `data/notes_az.csv` (generated), `tests/test_llm.py`
- Modify: `AGENTS.md` (replace the Gemini/`google-genai` SDK section with: Groq, `llm.chat`, model `openai/gpt-oss-120b`), delete `test_gemini.py`, remove `google-genai` from `requirements.txt`, add `pydantic`, `pytest`.

**Interfaces:**
- Produces: `chat(messages: list[dict], tools: list[dict] | None = None, response_format: dict | None = None, timeout: float = 30) -> dict` — returns `choices[0].message` dict. Reads keys from `.env` (`LLM_API_KEYS`, comma-separated) via `python-dotenv`. On HTTP 429/5xx/timeout tries the next key; after all keys fail raises `LLMError(Exception)`.
- Produces: `data/notes_az.csv` with columns `note`, `note_az` — one row per unique non-empty `note` from `load_events()` (≈158 rows).

- [ ] **Step 1: Write failing test** (`tests/test_llm.py`) — `test_rotates_on_429`: monkeypatch `llm._post` (the single function doing the HTTP call, signature `_post(key: str, body: dict, timeout: float) -> dict`) to raise `llm.RateLimited` for key 1 and return `{"choices":[{"message":{"content":"ok"}}]}` for key 2, with `llm.KEYS = ["k1","k2"]`; assert `chat([...])["content"] == "ok"`. `test_all_keys_fail`: every call raises → `pytest.raises(llm.LLMError)`.
- [ ] **Step 2: Run, expect FAIL**
- [ ] **Step 3: Implement `llm.py`** (stdlib `urllib.request`; map HTTP 429 and ≥500 and `TimeoutError`/`URLError` to `RateLimited`).
- [ ] **Step 4: Run, expect PASS**
- [ ] **Step 5: Write `translate_notes.py`** — batches of 20 unique notes per call, `response_format={"type":"json_object"}`, asks for `{"items":[{"note":..., "note_az":...}]}`. System prompt is exactly the glossary below plus: "Sən kərpic zavodu üzrə texniki tərcüməçisən. Operator qeydlərini (yunan və ya ingilis dilində) qısa, dəqiq Azərbaycan dilinə çevir. İzah əlavə etmə, uydurma etmə. Bilmədiyin termini orijinalda saxla."

```
ΦΟΥΡΝΟΣ = soba (kiln); ΒΑΓΟΝΙ(Α) = soba vaqonu/vaqonları; ΜΕΤΑΦΟΡΕΑΣ = konveyer;
ΞΗΡΑΝΤΗΡΙΟ = qurutma kamerası (dryer); ΚΟΠΤΙΚΟ = kəsici (cutter); ΣΥΡΜΑ = məftil;
ΒΑΛΒΙΔΑ = klapan; ΑΙΣΘΗΤΗΡΑΣ/ΜΑΤΙ = sensor ("göz"); ΩΘΗΤΗΡΑΣ = itələyici;
ΠΡΕΣΑ = ekstruder pres; ΑΝΕΛΚΥΣΤΗΡΑΣ = hidravlik lift; ΑΛΥΣΙΔΑ = zəncir;
ΓΛΙΣΤΡΑΕΙ = sürüşür; ΒΛΑΒΗ = nasazlıq; ΑΛΛΑΓΗ = dəyişdirmə; ΣΠΑΣΙΜΟ = qırılma
```
Runs once: `python translate_notes.py` → writes `data/notes_az.csv`; rerun only fills notes missing from the CSV.
- [ ] **Step 6: Verify** — `python -c "import pandas as pd; d=pd.read_csv('data/notes_az.csv'); print(len(d), d.note_az.isna().sum())"` → `<unique non-empty notes in load_events()> 0` (≈158). Then print notes for CUTTER 2025-10-03…10-15, HACKING STATION 2025-09-23…10-03, DRYER 2025-11-18…11-27 and **the user eyeballs them**; fix bad rows by hand in the CSV.
- [ ] **Step 7: Commit** — `git add llm.py translate_notes.py data/notes_az.csv tests/test_llm.py AGENTS.md requirements.txt && git rm test_gemini.py && git commit -m "feat: groq client with key rotation, pre-translated operator notes"`

---

### Task 3: Agent tools (`tools.py`)

**Files:**
- Create: `tools.py`, `tests/test_tools.py`

**Interfaces:**
- Consumes: Task 1 loaders, `red_days`, `signal_onsets`.
- Produces (all return JSON-serializable dicts; dates in/out as `"YYYY-MM-DD"`; floats rounded to 3 dp for ratios, 1 dp for minutes):
  - `get_kpi(start_date: str, end_date: str) -> {"days": [{"date","OEE","Availability","Performance","Quality","unplanned_stop_min"}]}` (max 15 days; wider range is clipped to the last 15).
  - `compare_with_baseline(date: str) -> {"date", "today": {...4 KPIs + unplanned_stop_min}, "baseline_median_10d": {...same keys}, "weakest_component": "Availability"|"Performance"|"Quality"}` — weakest = largest drop vs baseline.
  - `get_downtime_events(date: str, location: str | None = None) -> {"events": [{"id","location","group","stop","note_az","minutes","start"}], "total_unplanned_min"}` — unplanned only, sorted by minutes desc, max 25.
  - `find_recurring_signals(location: str, before_date: str, days: int = 14) -> {"location", "events": [same shape], "count", "signal_onsets": ["YYYY-MM-DD", ...]}` — unplanned events at `location` in `[before_date - days, before_date)`, max 25 newest.
  - `TOOL_SPECS: list[dict]` — OpenAI-format function specs for the four tools, Azerbaijani descriptions.
  - `run_tool(name: str, args: dict) -> dict` — dispatch; unknown name or bad args → `{"error": "..."}` (never raises).

- [ ] **Step 1: Write failing tests** (`tests/test_tools.py`)

```python
from tools import get_kpi, compare_with_baseline, get_downtime_events, find_recurring_signals, run_tool, TOOL_SPECS

def test_oct15_cutter_dominates():
    r = get_downtime_events("2025-10-15")
    assert r["events"][0]["location"] == "CUTTER"
    assert all(e["id"].startswith("EVT-") for e in r["events"])

def test_baseline_names_availability():
    assert compare_with_baseline("2025-10-15")["weakest_component"] == "Availability"

def test_recurring_cutter_has_onset():
    r = find_recurring_signals("CUTTER", "2025-10-15")
    assert r["count"] >= 5 and "2025-10-10" in r["signal_onsets"]

def test_calm_day_and_bad_input():
    assert get_downtime_events("2025-12-25")["events"] == []   # no data day → empty, no error
    assert "error" in run_tool("nope", {})
    assert "error" in run_tool("get_kpi", {"start_date": "x"})

def test_kpi_clipped_and_specs():
    assert len(get_kpi("2025-09-01", "2025-12-31")["days"]) == 15
    assert {s["function"]["name"] for s in TOOL_SPECS} == {
        "get_kpi", "compare_with_baseline", "get_downtime_events", "find_recurring_signals"}
```

- [ ] **Step 2: Run, expect FAIL**
- [ ] **Step 3: Implement `tools.py`**
- [ ] **Step 4: Run, expect PASS** (full suite)
- [ ] **Step 5: Commit** — `git commit -am "feat: read-only agent tools"` (add `tools.py`, test file)

---

### Task 4: Agent loop + cache (`agent.py`)

**Files:**
- Create: `agent.py`, `tests/test_agent.py`, `cache/` (generated)

**Interfaces:**
- Consumes: `llm.chat`, `llm.LLMError`, `tools.TOOL_SPECS`, `tools.run_tool`.
- Produces:
  - Pydantic models exactly as in PLAN.md §4: `Cause(title: str, reasoning: str, evidence_ids: list[str], status: Literal["təsdiqləndi","rədd edildi","ehtimal"])`, `Result(what_happened: str, causes: list[Cause], checklist: list[str], responsible: str, priority: Literal["Təcili","Planlı","Müşahidə"])`.
  - `investigate(date: str) -> Iterator[dict]` — yields steps: `{"type":"tool_call","name","args"}`, `{"type":"tool_result","name","summary"}` (summary = one Azerbaijani line, e.g. `"12 hadisə, ən böyüyü CUTTER 277 dəq"`), finally `{"type":"final","result": Result}` or `{"type":"error","message"}`.
  - `verify_evidence(result: Result, seen_ids: set[str]) -> Result` — drops unseen IDs; a non-`"rədd edildi"` cause left with no IDs becomes `"ehtimal"`.
  - `load_cache(date) -> list[dict] | None`, and `investigate` writes `cache/<date>.json` (steps with `result` as `model_dump()`) after every successful final.

Loop: system prompt (Azerbaijani) = PLAN.md §4 prompt + "Əvvəl `compare_with_baseline`, sonra hadisələr, sonra təkrarlanan siqnallar. Hər hipotezi alət nəticəsi ilə təsdiqlə və ya rədd et. Tərcümə etmə, `note_az` sahəsini işlət." Up to 6 tool rounds (`tools=TOOL_SPECS`); collect every `EVT-` id from tool results into `seen_ids`. Then one final call without tools, `response_format={"type":"json_schema","json_schema":{"name":"result","schema":Result.model_json_schema()}}`; parse with `Result.model_validate_json`; on failure retry once, then yield `error`. On `LLMError` at any point: if `load_cache(date)` exists, yield its steps with `"cached": True` added; else yield `error`.

- [ ] **Step 1: Write failing tests** (`tests/test_agent.py`) — no network: monkeypatch `agent.chat`.
  - `test_verify_evidence_drops_unseen`: cause with `["EVT-001","EVT-999"]`, `seen={"EVT-001"}` → `["EVT-001"]`; cause with only `["EVT-999"]` and status `"təsdiqləndi"` → `[]` and `"ehtimal"`.
  - `test_loop_runs_tool_then_final`: fake `chat` returns one `tool_calls` message calling `get_downtime_events` for `2025-10-15`, then a valid `Result` JSON citing that day's first event ID; assert step types are `["tool_call","tool_result","final"]` and the final cause keeps the ID.
  - `test_bad_json_retries_once`: fake final returns `"not json"` twice → last step is `error`; returns `"not json"` then valid JSON → `final`.
  - `test_llm_error_uses_cache`: write `cache/2099-01-01.json` with one final step, fake `chat` raises `LLMError` → steps all have `cached=True`; with no cache file → single `error` step.
- [ ] **Step 2: Run, expect FAIL**
- [ ] **Step 3: Implement `agent.py`**
- [ ] **Step 4: Run, expect PASS**
- [ ] **Step 5: Live smoke** — `python -c "from agent import investigate; [print(s) for s in investigate('2025-10-15')]"` → final cause mentions CUTTER/konveyer with real `EVT-` ids; repeat for `2025-10-03` (HACKING STATION). Both write `cache/*.json`.
- [ ] **Step 6: Commit** — `git add agent.py tests/test_agent.py cache/ && git commit -m "feat: tool-calling agent with evidence check and cache fallback"`

---

### Task 4b: Independent auditor — HAL-X THX-02 (`verifier.py`)

Role: the LLM investigates and proposes causes; THX-02 (Azerbaijani decision model, free API, no key) independently scores each cause against the tool evidence. Tested 2 Dec on 15 Oct evidence: true causes 0.83 / 0.98, false causes 0.005 / 0.015 (THX-01 was much worse, do not use).

**Files:**
- Create: `verifier.py`, `tests/test_verifier.py`
- Modify: `agent.py` (Cause model + call after `verify_evidence`), `app.py` badge (Task 5)

**Interfaces:**
- `Cause` gains two fields excluded from the LLM schema (set by Python only): `audit: float | None = None`, `audit_disagrees: bool = False`. Use `Field(default=None, exclude=False)` and build the LLM schema from a separate `CauseLLM`/`ResultLLM` (same fields minus audit) so the model never fills them.
- `score_claim(claim: str, evidence: str, timeout: float = 8) -> float | None` — POST `https://api.hal-x.ai/v1/systemone`, body `{"model":"thx-02","state": evidence,"questions":{"h":{"type":"noul","question":"Does the evidence support this statement? " + claim}}}`, header `User-Agent: sanayepulse/1.0`; returns `answers.h.noul`; any error/timeout → `None`.
- `audit(result: Result, evidence: str) -> Result` — for each cause sets `audit = score_claim(cause.title + ". " + cause.reasoning, evidence)`; if status `"təsdiqləndi"` and `audit is not None and audit < 0.5` → status `"ehtimal"`, `audit_disagrees = True`. Evidence string = JSON of all tool results of the run, truncated to 6000 chars. If every call returns None, result unchanged (demo continues without badges).
- `agent.investigate` calls `audit` right after `verify_evidence`, before caching; yields `{"type":"tool_call","name":"HAL-X THX-02 audit","args":{}}` then a `tool_result` summary like `"3 səbəb yoxlandı, 1 uyğunsuzluq"` so the audit shows in the live trace.

- [ ] **Step 1: Failing tests** (monkeypatch `verifier._post`): `test_downgrades_on_disagreement` (confirmed cause, score 0.2 → `"ehtimal"`, `audit_disagrees`); `test_keeps_on_agreement` (0.83 → stays `"təsdiqləndi"`, `audit == 0.83`); `test_api_down_leaves_result` (`_post` raises → audit None, status unchanged); `test_rejected_cause_not_upgraded` ("rədd edildi" with 0.9 stays rejected).
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement.** **Step 4: Run, expect PASS.**
- [ ] **Step 5: Live check** — `python -c "from verifier import score_claim; print(score_claim('The OEE drop was caused by a raw material shortage.', 'Unplanned stops: CUTTER conveyor replacement 277 min. No material shortage events.'))"` → value < 0.1.
- [ ] **Step 6: Commit** — `git add verifier.py tests/test_verifier.py agent.py && git commit -m "feat: HAL-X THX-02 independent audit of causes"`

---

### Task 5: Streamlit UI (`app.py`)

**Files:**
- Modify: `app.py` (replace the skeleton)

**Interfaces:**
- Consumes: `load_oee`, `load_events`, `red_days`, `signal_onsets`, `lead_time_days`, `investigate`.

Layout (one page, dark theme already configured):
1. Title "SənayePulse AI" + one-line subtitle; KPI row: last day OEE, red-day count, early-signal count.
2. OEE line chart (Plotly is not installed → use `st.altair_chart`, Altair ships with Streamlit): OEE line, red points on `red_days`, yellow ticks on `signal_onsets` dates (tooltip: location).
3. Day selector `st.selectbox` listing red days first (label `"🔴 2025-10-15 — OEE 14%"`), then all days. Under it, if a signal onset at the dominant location precedes the red day: banner `"⏱ Sistem bu problemi {N} gün əvvəl görərdi ({location}, {onset date})"` via `lead_time_days`.
4. Button "Araşdır" → `st.status("Agent araşdırır…")` streams each step (`🔧 get_downtime_events(2025-10-15)` / `→ summary`); a `cache` badge when `cached`.
5. Three blocks with exact headings "1. Nə baş verdi?", "2. Mümkün səbəb nədir?", "3. Nəyi yoxlamaq lazımdır?". Causes shown with ✅/❌/❓ by status, a badge `Müstəqil yoxlama (HAL-X): 83%` when `audit` is set, and `⚠ auditor razı deyil` when `audit_disagrees` and evidence IDs as chips; under each cause, cited events are shown inline (not in an expander): id, location, minutes, and for non-empty notes `🇬🇷 <original> → 🇦🇿 <note_az>` (show only the original when it is already English). Block 3 = checklist + "Məsul: …" + priority badge (this is the Work Order).
6. Footer: data source credit from Global Constraints.

`error` steps render `st.error` with the message; nothing raises to the page.

- [ ] **Step 1: Implement `app.py`**
- [ ] **Step 2: Verify manually** — `streamlit run app.py`; check: red points on 7 days; selecting 2025-10-15 shows the "5 gün əvvəl" banner; "Araşdır" streams steps and fills 3 blocks; set `LLM_API_KEYS=bad` in env and rerun 2025-10-15 → cache badge, no traceback.
- [ ] **Step 3: Commit** — `git commit -am "feat: streamlit dashboard with live agent trace"`

---

### Task 6: Demo hardening + pitch (16:00–16:45, no new features)

- [ ] Run the full suite: `python -m pytest -q` → all pass.
- [ ] Cache fresh runs for `2025-10-15` and `2025-10-03`; optional `2025-12-01`.
- [ ] Record a 60–90 s screen video of the 2025-10-15 flow as backup.
- [ ] 4–5 slides per PLAN.md §7. Slide numbers come only from the app: OEE 14%, "5 gün əvvəl", 7 red days / 14 early-signal onsets over 62 days. Data credit on the last slide. One slide line: "LLM araşdırır, yerli HAL-X THX-02 müstəqil yoxlayır."
- [ ] Commit, zip or push per HackathonHost rules, upload by 16:45.
