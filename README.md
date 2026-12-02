# SənayePulse AI

**Sənaye 4.0 Hakatonu 2026, Çağırış 05: "Göstəricinin niyə pisləşdiyini gec anlamaq"**

Bu, zavod göstəricisinin (OEE) pisləşməsini özü aşkarlayan bir Sİ agentidir. Agent səbəbi jurnallarda araşdırır və üç suala sübutla cavab verir: *Nə baş verdi? Mümkün səbəb nədir? Nəyi yoxlamaq lazımdır?*

## Necə işləyir

1. **Aşkarlama (Python, LLM yoxdur).** Gün qırmızı sayılır, əgər OEE son 10 iş gününün medianından ≥20 p.p. aşağıdırsa. Erkən siqnal yanır, əgər bir avadanlıqda 7 gündə ≥5 plansız dayanma olubsa və bu, həmin avadanlığın normal həftəlik sayının ≥2 qatıdırsa. Real datada nəticə belədir: 9 okt-da CUTTER-də xəbərdarlıq yanıb, 15 okt-da isə qəza olub (OEE 14%), yəni **6 gün əvvəl**.
2. **Agent (Groq `openai/gpt-oss-120b`, tool calling).** Agentin 4 aləti var və hamısı yalnız oxuyur. Hansı aləti çağıracağına agent özü qərar verir, hipotezləri təsdiq və ya rədd edir. Bütün rəqəmləri Python hesablayır. Sübut kimi göstərilən hər ID Python tərəfindən yoxlanılır.
3. **Müstəqil auditor (HAL-X THX-02).** Bu, Azərbaycan istehsalı olan qərar modelidir. LLM-in irəli sürdüyü hər səbəbin sübutla dəstəklənib-dəstəklənmədiyini ayrıca qiymətləndirir.
4. **Operator qeydləri.** Yunanca operator qeydləri əvvəlcədən, sahə lüğəti ilə Azərbaycan dilinə tərcümə olunub (`data/notes_az.csv`).
5. **UI (Next.js).** UI ISA-101 üslubundadır və bunları göstərir: xəbərdarlıqlar, səhər brifinqi, OEE qrafiki, agentin canlı izi, Work Order (.md formatında yükləmək olur) və əlavə suallar üçün chat.

## İşə salmaq

```bash
# backend (Python 3.11): pandas, pydantic, fastapi, uvicorn, python-dotenv
cp .env.example .env   # LLM_API_KEYS=<groq açarları, vergüllə>, GROQ_MODEL=openai/gpt-oss-120b
uvicorn api:app --port 8000
# frontend
cd web && npm install && npm run dev   # http://localhost:3000
```

API əlçatmaz olsa, 7 qırmızı gün üçün `cache/` qovluğundakı hazır nəticələr göstərilir. UI-ı API olmadan işə salmaq üçün: `NEXT_PUBLIC_MOCK=1 npm run dev`.

Testlər: `python -m pytest -q tests`

## Data

P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd. *"Overall Equipment Effectiveness and Downtime datasets in Heavy Clay production line"*: https://zenodo.org/records/17855209 (CC BY 4.0).
