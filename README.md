# SənayePulse AI

**Sənaye 4.0 Hakatonu 2026, Çağırış 05: "Göstəricinin niyə pisləşdiyini gec anlamaq"**

Bu, zavod göstəricisinin (OEE) pisləşməsini özü aşkarlayan bir Sİ agentidir. Agent səbəbi jurnallarda araşdırır və üç suala sübutla cavab verir: *Nə baş verdi? Mümkün səbəb nədir? Nəyi yoxlamaq lazımdır?*

## Necə işləyir

1. **Aşkarlama (Python, LLM yoxdur).** Gün qırmızı sayılır, əgər OEE son 10 iş gününün medianından ≥20 p.p. aşağıdırsa. **Diqqət siqnalı** yanır, əgər bir avadanlıqda 7 gündə ≥5 plansız dayanma olubsa və bu, həmin avadanlığın normal həftəlik sayının ≥2 qatıdırsa. Bu, proqnoz modeli deyil, sadə statistik qaydadır. Mexanikə hansı avadanlığa birinci baxmalı olduğunu göstərir. Keçmiş data üzərində sınaq (backtest) nəticəsi: 15 siqnaldan 3-ü həmin avadanlıqda 7 gün ərzində baş verən qəzadan əvvəl gəlib. Nümunə: 9 okt-da Kəsicidə diqqət siqnalı yanıb, 15 okt-da Kəsicinin konveyeri dəyişdirilib və xətt 277 dəqiqə dayanıb (OEE 14%).
2. **Agent (Groq `openai/gpt-oss-120b`, tool calling).** Agentin 4 aləti var və hamısı yalnız oxuyur. Hansı aləti çağıracağına agent özü qərar verir, hipotezləri təsdiq və ya rədd edir. Bütün rəqəmləri Python hesablayır. Sübut kimi göstərilən hər ID Python tərəfindən yoxlanılır. Groq limitə düşəndə sistem əvvəl digər açarlara, sonra ehtiyat modellərə keçir.
3. **Müstəqil auditor (HAL-X THX-02).** Bu, Azərbaycan istehsalı olan qərar modelidir. LLM-in irəli sürdüyü hər səbəbin sübutla dəstəklənib-dəstəklənmədiyini ayrıca qiymətləndirir. Bal yalnız nişan kimi göstərilir, rədd edilmiş səbəblər yoxlanmır.
4. **Operator qeydləri.** Yunanca operator qeydləri əvvəlcədən, sahə lüğəti ilə Azərbaycan dilinə tərcümə olunub (`data/notes_az.csv`).
5. **UI (Next.js).** UI bunları göstərir: OEE qrafiki və təqvim, sabit paneldə gündəlik vəziyyət (diqqət siqnalı və yaxşı gedənlərlə birlikdə), dərin araşdırma (Sİ-nin addımları, 3 cavab, iş tapşırığını çap dialoqundan PDF kimi saxlamaq olur) və üzən Sİ köməkçi (chat).

## İşə salmaq

```bash
# backend (Python 3.11): pandas, pydantic, fastapi, uvicorn, python-dotenv
cp .env.example .env   # LLM_API_KEYS=<groq açarları, vergüllə>, GROQ_MODEL=openai/gpt-oss-120b
uvicorn api:app --port 8000
# frontend
cd web && npm install && npm run dev   # http://localhost:3000
```

**Demo rejimi:** "Araşdır" düyməsi standart olaraq `cache/` qovluğundakı əvvəlcədən yaradılmış nəticəni addım-addım oynadır (`/api/investigate?mode=replay`). Səbəbi budur ki, səhnədə LLM-in limiti və ya gecikməsi demonu pozmasın. Canlı araşdırma üçün: `mode=live`. Sİ köməkçi (chat) həmişə canlı işləyir. UI-ı API olmadan işə salmaq üçün: `NEXT_PUBLIC_MOCK=1 npm run dev`.

Testlər: `python -m pytest -q tests`

## Data

P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd. *"Overall Equipment Effectiveness and Downtime datasets in Heavy Clay production line"*: https://zenodo.org/records/17855209 (CC BY 4.0).
