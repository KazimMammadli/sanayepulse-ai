# SənayePulse AI — Cursor qaydaları

Plan: `PLAN.md`. Əvvəlcə onu oxu.

## Məhdudiyyətlər
- Solo hakaton, iş vaxtı 11:30–13:00 + 14:00–17:00. Təhvil 16:45-dən gec olmamalıdır.
- UI mətnləri, agentin cavabları, Work Order: təbii, peşəkar **Azərbaycan dilində**.
- Auth, DB, Docker, LangChain/CrewAI YOXDUR. State yaddaşda + `data/` CSV-ləri.

## Mühit
- Python: `~/miniforge3/envs/aiml/bin/python` (conda `aiml`, Python 3.11).
- İşə salmaq: API `~/miniforge3/envs/aiml/bin/uvicorn api:app --port 8000` (FastAPI, `api.py`) + UI `web/` (Next.js, `npm run dev`, :3000). Demo rejimi defolt `replay` (`cache/*.json`); `mode=live` real LLM çağırır.
- API açarı: `.env` → `LLM_API_KEYS`, `GROQ_MODEL`. Test: `python -m pytest -q tests`

## Backend qaydaları
- LLM HEÇ VAXT rəqəm hesablamır (OEE, dəqiqə, faiz, AZN). Bütün hesablama `pandas` ilə, alət funksiyalarında.
- Agent yalnız `tools.py`-dakı read-only funksiyaları çağırır. `exec()`, `eval()`, LLM-in yazdığı SQL/kod qadağandır.
- Agentin göstərdiyi hər sübut ID-si (`EVT-xxx`) alətlərin qaytardığı ID-lər arasında olmalıdır — Python yoxlayır.
- LLM: Groq, əsas model `openai/gpt-oss-120b` (`GROQ_MODEL`), ehtiyat modellər `GROQ_FALLBACK_MODELS`; yalnız `llm.chat(messages, tools=None, response_format=None)` (`llm.py`, açarlar `.env` → `LLM_API_KEYS`). 429/5xx-də növbəti açara, istənilən xətada növbəti modelə keçir; ümumi limit 25 san. Cavab `message` dict-dir (`content`, `tool_calls`).
- API xətası səhifəni çökdürməməlidir: demo ssenariləri üçün cache-lənmiş cavab (`cache/*.json`) oynadılır.

## UI qaydaları (Next.js, `web/`)
- Tünd tema. Bir səhifə, API `http://localhost:8000` (`/api/overview`, `/api/investigate`, `/api/chat`, `/api/brief`, `/api/events`), SSE ilə.
- 3 başlıq mütləq: "1. Nə baş verdi?", "2. Mümkün səbəb nədir?", "3. Nəyi yoxlamaq lazımdır?".
- Agent addımları canlı axınla göstərilir.
