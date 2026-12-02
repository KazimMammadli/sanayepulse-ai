# SənayePulse AI — Cursor qaydaları

Plan: `PLAN.md`. Əvvəlcə onu oxu.

## Məhdudiyyətlər
- Solo hakaton, iş vaxtı 11:30–13:00 + 14:00–17:00. Təhvil 16:45-dən gec olmamalıdır.
- UI mətnləri, agentin cavabları, Work Order: təbii, peşəkar **Azərbaycan dilində**.
- Auth, DB, Docker, React, LangChain/CrewAI YOXDUR. State yaddaşda + `data/` CSV-ləri.

## Mühit
- Python: `~/miniforge3/envs/aiml/bin/python` (conda `aiml`, Python 3.11).
- İşə salmaq: `~/miniforge3/envs/aiml/bin/streamlit run app.py`
- API açarı: `.env` → `LLM_API_KEYS`, `GROQ_MODEL`. Test: `python -m pytest -q tests`

## Backend qaydaları
- LLM HEÇ VAXT rəqəm hesablamır (OEE, dəqiqə, faiz, AZN). Bütün hesablama `pandas` ilə, alət funksiyalarında.
- Agent yalnız `tools.py`-dakı read-only funksiyaları çağırır. `exec()`, `eval()`, LLM-in yazdığı SQL/kod qadağandır.
- Agentin göstərdiyi hər sübut ID-si (`EVT-xxx`) alətlərin qaytardığı ID-lər arasında olmalıdır — Python yoxlayır.
- LLM: Groq, model `openai/gpt-oss-120b`; yalnız `llm.chat(messages, tools=None, response_format=None)` (`llm.py`, açarlar `.env` → `LLM_API_KEYS`, 429/5xx-də növbəti açara keçir). Cavab `message` dict-dir (`content`, `tool_calls`).
- API xətası səhifəni çökdürməməlidir: demo ssenariləri üçün cache-lənmiş cavab (`cache/*.json`) oynadılır.

## UI qaydaları (Streamlit)
- Tünd tema (`.streamlit/config.toml`). Bir səhifə.
- 3 başlıq mütləq: "1. Nə baş verdi?", "2. Mümkün səbəb nədir?", "3. Nəyi yoxlamaq lazımdır?".
- Agent addımları `st.status` içində canlı göstərilir.
