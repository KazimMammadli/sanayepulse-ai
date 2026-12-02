# SənayePulse AI — Cursor qaydaları

Plan: `PLAN.md`. Əvvəlcə onu oxu.

## Məhdudiyyətlər
- Solo hakaton, iş vaxtı 11:30–13:00 + 14:00–17:00. Təhvil 16:45-dən gec olmamalıdır.
- UI mətnləri, agentin cavabları, Work Order: təbii, peşəkar **Azərbaycan dilində**.
- Auth, DB, Docker, React, LangChain/CrewAI YOXDUR. State yaddaşda + `data/` CSV-ləri.

## Mühit
- Python: `~/miniforge3/envs/aiml/bin/python` (conda `aiml`, Python 3.11).
- İşə salmaq: `~/miniforge3/envs/aiml/bin/streamlit run app.py`
- API açarı: `.env` → `GEMINI_API_KEY`. Test: `python test_gemini.py`

## Backend qaydaları
- LLM HEÇ VAXT rəqəm hesablamır (OEE, dəqiqə, faiz, AZN). Bütün hesablama `pandas` ilə, alət funksiyalarında.
- Agent yalnız `tools.py`-dakı read-only funksiyaları çağırır. `exec()`, `eval()`, LLM-in yazdığı SQL/kod qadağandır.
- Agentin göstərdiyi hər sübut ID-si (`EVT-xxx`) alətlərin qaytardığı ID-lər arasında olmalıdır — Python yoxlayır.
- SDK: `google-genai` Interactions API, model `gemini-4-hydrogen`:
  - Alət çağırışı: `client.interactions.create(model=..., input=..., tools=[...])` → `step.type == "function_call"` (`name`, `arguments`, `id`).
  - Nəticəni qaytarmaq: `input=[{"type": "function_result", "name", "call_id", "result": [{"type": "text", "text": json}]}]`, `previous_interaction_id=r.id`, `tools` hər dəfə yenidən göndərilir.
  - Yekun JSON: `response_format={"type": "text", "mime_type": "application/json", "schema": Model.model_json_schema()}` → `Model.model_validate_json(r.output_text)`.
  - İşlək nümunə: `test_gemini.py`.
- API xətası səhifəni çökdürməməlidir: demo ssenariləri üçün cache-lənmiş cavab (`cache/*.json`) oynadılır.

## UI qaydaları (Streamlit)
- Tünd tema (`.streamlit/config.toml`). Bir səhifə.
- 3 başlıq mütləq: "1. Nə baş verdi?", "2. Mümkün səbəb nədir?", "3. Nəyi yoxlamaq lazımdır?".
- Agent addımları `st.status` içində canlı göstərilir.
