# SənayePulse AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Streamlit app that flags bad OEE days and early warning signals on real brick-plant data, then runs a Groq tool-calling agent that answers "Nə baş verdi? / Mümkün səbəb nədir? / Nəyi yoxlamaq lazımdır?" with evidence IDs.

**Architecture:** Pandas does every number (`detect.py`, `tools.py`). A small agent loop (`agent.py`) lets `openai/gpt-oss-120b` on Groq call read-only tools, then emits a schema-validated JSON report; Python drops evidence IDs it never returned. Greek operator notes are pre-translated once to `data/notes_az.csv` so the agent never translates live. Successful runs are cached to `cache/<date>.json` and replayed if the API fails.

**Tech Stack:** Python 3.11 (conda `aiml`), pandas, pydantic, FastAPI + uvicorn (installed), pytest, Groq via stdlib `urllib`; UI: Next.js (App Router, TypeScript, Tailwind, Recharts) in `web/`, run locally. Vercel deploy only if time remains.

**Spec:** decisions made with the user in the 2 Dec session (authoritative). `PLAN.md` (Antigravity, 1 Dec) is background only and NOT binding. Session decisions: real Zenodo data; Groq gpt-oss-120b; Python computes all numbers; pre-translated notes shown inline 🇬🇷→🇦🇿; HAL-X THX-02 independent auditor; UI = Next.js local; chat follow-up + morning brief included; Gemini-review fixes G1–G4 (marked below).

## Global Constraints

- Python: `~/miniforge3/envs/aiml/bin/python`; tests: `~/miniforge3/envs/aiml/bin/python -m pytest -q`; run: `uvicorn api:app --port 8000` + `cd web && npm run dev` (port 3000). All commands from `sanayepulse/`.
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

### Task 1b: Signal fix (Gemini G1) — `detect.py`

9 Oct is itself a red day (OEE 47%, 7 CUTTER stops) but the onset fired 10 Oct — a judge would call it late. Change the window to end-of-day: `last7` = events in `(d-7d, d]` (include day d), baseline window shifts the same way `[lo, d-7d]`. Drop events with empty `location` before grouping.
- [ ] Tests first: update `tests/test_detect.py` — CUTTER onset on `2025-10-09`; `lead_time_days(on, "CUTTER", 2025-10-15) == 6`; add `assert "" not in set(on.location)`. Re-pin the total onset count to whatever the new rule yields and state it in the report (it is a calibration value, not a spec value).
- [ ] Implement, run `pytest -q tests`, commit `fix: end-of-day early signal, drop empty location`.

### Task 3: Agent tools (`tools.py`)

**Interfaces** (all JSON-serializable dicts, dates `"YYYY-MM-DD"`, ratios 3 dp, minutes 1 dp):
- `get_kpi(start_date, end_date) -> {"days":[{"date","OEE","Availability","Performance","Quality","unplanned_stop_min","lost_bricks"}]}` — max 15 days (clip to last 15). `lost_bricks = round(idealQty - goodQty)` from the OEE CSV columns `Sumof idealProductionQuantity` and `Sum of goodQty` (Gemini G3) — add these to `load_oee` as `ideal_qty`, `good_qty`.
- `compare_with_baseline(date) -> {"date","today":{4 KPIs, unplanned_stop_min, lost_bricks},"baseline_median_10d":{same},"weakest_component":"Availability"|"Performance"|"Quality"}`.
- `get_downtime_events(date, location=None) -> {"events":[{"id","location","group","stop","type","note","note_az","minutes","start"}],"total_unplanned_min","total_planned_in_oee_min"}` — Unplanned AND `Planned - Included in OEE` (Gemini G3; field `type` tells them apart), sorted by minutes desc, max 25. `Planned - Not included in OEE` excluded.
- `find_recurring_signals(location, before_date, days=14) -> {"location","events":[same shape],"count","signal_onsets":[...]}` — unplanned only, window `[before_date-days, before_date)`, max 25 newest.
- `TOOL_SPECS` (OpenAI function format, Azerbaijani descriptions), `run_tool(name, args) -> dict` (never raises; `{"error": ...}`).
- [ ] Tests (`tests/test_tools.py`): 15 Oct top event location CUTTER and ids start `EVT-`; `compare_with_baseline("2025-10-15")["weakest_component"] == "Availability"`; `find_recurring_signals("CUTTER","2025-10-15")` count ≥ 5 and contains onset `2025-10-09`; a 15 Oct event list contains at least one `type != "Unplanned"` OR the test asserts `total_planned_in_oee_min >= 0` (pick whichever the data supports, state which); calm day `2025-12-25` → empty events; `run_tool("nope",{})` and bad args → `error`; `get_kpi` clipped to 15 and has `lost_bricks`; `TOOL_SPECS` names set.
- [ ] Implement, `pytest -q tests`, commit `feat: read-only agent tools`.

### Task 4: Agent loop + chat + brief + cache (`agent.py`)

**Interfaces:**
- Pydantic `Cause(title, reasoning, evidence_ids: list[str], status: Literal["təsdiqləndi","rədd edildi","ehtimal"], audit: float|None=None, audit_disagrees: bool=False)`, `Result(what_happened, causes: list[Cause], checklist: list[str], responsible: str, priority: Literal["Təcili","Planlı","Müşahidə"])`. LLM schema built from a copy without `audit*` fields.
- `investigate(date) -> Iterator[dict]` steps `{"type":"tool_call","name","args"}`, `{"type":"tool_result","name","summary"}`, `{"type":"final","result": dict}`, `{"type":"error","message"}`; `"cached": True` on replayed steps.
- `verify_evidence(result, seen_ids) -> Result` (drop unseen ids; non-rejected cause left with none → `"ehtimal"`).
- `chat_answer(date, question, history: list[dict]) -> Iterator[dict]` — same tool loop (max 4 rounds), system prompt includes the day's cached final result if present; final step `{"type":"answer","text": str, "evidence_ids":[...]}` (ids verified the same way).
- `morning_brief(as_of: str) -> dict` — Python collects: red days and signal onsets in the 7 days up to `as_of`, plus `lead_time_days` where applicable; one LLM call (no tools) writes 4–6 Azerbaijani bullet lines from that JSON only; returns `{"as_of","alerts":[...python items...],"text": str}`; on LLMError returns alerts with `text=None`.
- System prompt (Gemini G2): no fixed tool order. "Özün qərar ver hansı aləti çağırasan. Ən azı iki hipotez qur və ən azı birini alətlə yoxlayıb rədd et. Rəqəm hesablamırsan. `note_az` sahəsini işlət, tərcümə etmə. Planlı dayanmalar (`type`) səbəb deyil, kontekstdir."
- Max 4 tool rounds (G2). Final: `response_format` `json_schema`; on HTTP 400 or invalid JSON fall back once to `{"type":"json_object"}` with the schema pasted into the prompt, validate with Pydantic; then `error`.
- On `LLMError`: replay `cache/<date>.json` if present else `error`. Successful finals are written to `cache/<date>.json`.
- [ ] Tests (monkeypatch `agent.chat`, no network): `test_verify_evidence_drops_unseen`; `test_loop_runs_tool_then_final`; `test_bad_json_falls_back_then_errors`; `test_llm_error_uses_cache`; `test_chat_answer_returns_text`; `test_brief_without_llm_keeps_alerts`.
- [ ] Implement; live smoke for `2025-10-15` and `2025-10-03`; commit `feat: agent loop, chat, morning brief, cache`.

### Task 5: HTTP API (`api.py`, FastAPI)

- `GET /api/overview` → `{"days":[{date,OEE,Availability,Performance,Quality,lost_bricks,red:bool}], "red_days":[...], "onsets":[{date,location,last7}], "source":"<data credit>"}`.
- `GET /api/investigate?date=YYYY-MM-DD` → Server-Sent Events, one `data: <json step>` per step from `investigate`, then `event: end`.
- `POST /api/chat` `{date, question, history}` → SSE of `chat_answer` steps.
- `GET /api/brief?as_of=YYYY-MM-DD` (default: last data day) → `morning_brief`.
- `GET /api/events?ids=EVT-001,EVT-002` → event rows (for evidence chips).
- CORS for `http://localhost:3000`. Never 500 with a traceback: wrap generators, emit `error` step.
- [ ] Tests with `fastapi.testclient`: overview has 62 days and 7 red; events endpoint returns requested ids; investigate stream with monkeypatched `agent.chat` yields `final`. Commit `feat: FastAPI layer`.

### Task 6: Next.js UI (`web/`)

Single page, dark industrial dashboard, all text Azerbaijani, uses `NEXT_PUBLIC_API=http://localhost:8000`.
1. Header "SənayePulse AI" + **Aktiv xəbərdarlıqlar** strip (G4) from `/api/overview`: latest red days and signal onsets as clickable chips.
2. **Səhər brifinqi** card (from `/api/brief`): bullets + "Yenilə".
3. OEE chart (Recharts line): red dots on red days, yellow markers on onsets (tooltip location); click a point selects the day.
4. Selected day panel: KPI tiles (OEE, Availability, Performance, Quality, itirilmiş kərpic) vs baseline; banner "⏱ Sistem bunu {N} gün əvvəl görmüşdü ({location}, {date})" when `lead_time` exists (compute in `/api/overview` per red day: add `lead` field there — Task 5 owns it).
5. "Araşdır" button → EventSource live trace list (🔧 tool, → summary, cache badge).
6. Three blocks with exact headings "1. Nə baş verdi?", "2. Mümkün səbəb nədir?", "3. Nəyi yoxlamaq lazımdır?"; causes with ✅/❌/❓, HAL-X badge `Müstəqil yoxlama (HAL-X): 83%`, `⚠ auditor razı deyil`; evidence inline: id · location · minutes · `🇬🇷 original → 🇦🇿 note_az` (only original if English). Block 3 = Work Order: checklist, Məsul, priority, **"Yüklə (.md)"** button (G4).
7. Chat box under the report: question → streamed answer with evidence chips.
8. Footer data credit.
Error steps render a calm red box; the page never crashes.
- [ ] `npm run build` passes; manual check against items 1–8 with API running. Commit `feat: Next.js dashboard`.

### Task 4b: HAL-X THX-02 auditor — moved after UI (Gemini G3/G4 risk note)
(Spec below unchanged, plus:) send a short fact list (date, KPI vs baseline, top cited events as one line each), NOT raw JSON; call per cause in parallel (`ThreadPoolExecutor`, timeout 4 s). Live acceptance check before wiring into UI: on 15 Oct and 3 Oct real Azerbaijani causes, true cause > 0.75 and a false cause < 0.25; if it fails, do not wire it (ledger ruling, tell user).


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


---

### Task 7: Demo hardening + pitch (16:00–16:45, no new features)

- [ ] `pytest -q tests` green; `npm run build` green.
- [ ] Cache finals for all 7 red days (G2).
- [ ] Optional if before 15:45: deploy to Vercel (user enters Groq keys in Vercel dashboard themself).
- [ ] 60–90 s screen recording of the 15 Oct flow as backup.
- [ ] 4–5 slides; numbers only from the app ("9 okt xəbərdarlıq → 15 okt qəza, 6 gün"); one line "LLM araşdırır, yerli HAL-X THX-02 müstəqil yoxlayır" only if 4b shipped; data credit.
