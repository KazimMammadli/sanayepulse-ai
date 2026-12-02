# SənayePulse AI

> **İstehsal göstəricisi (OEE) pisləşəndə səbəbi saatlarla deyil, saniyələrlə, sübutla tapan Sİ agenti.**
> Sənaye 4.0 Hakatonu 2026: Çağırış 05, *"Göstəricinin niyə pisləşdiyini gec anlamaq"*.

**🌐 Canlı demo:** https://sanayepulse-ai.vercel.app (statik demo rejimi; "Araşdır" 7 qırmızı gün üçün işləyir, ən yaxşı nümunə 15 okt-dur)

![SənayePulse AI dashboard](docs/img/dashboard.png)

## Problem
İstehsal rəhbəri gündəlik OEE göstəricisinin kəskin düşdüyünü görəndə səbəbi tapmaq üçün ayrı-ayrı Excel cədvəllərini əl ilə tutuşdurmalıdır: OEE hesabatı, dayanma qeydləri və operator qeydləri. Bu iş saatlar aparır və qərar gecikir.

## Həll
SənayePulse AI pisləşmiş günü özü aşkarlayır. Səbəbi dayanma qeydlərində araşdırır və üç suala sübutla cavab verir:
1. **Nə baş verdi?**
2. **Mümkün səbəb nədir?**
3. **Nəyi yoxlamaq lazımdır?** Cavab hər işin icraçısı göstərilmiş iş tapşırığıdır və PDF kimi yüklənir.

Əlavə olaraq iki funksiya var:
- **Gündəlik vəziyyət paneli:** yaxşı gedənlər, əsas problem və təkrarlanan dayanmalar üzrə diqqət siqnalı.
- **Sİ köməkçi:** əlavə suallara cavab verir.

## Necə işləyir

```mermaid
flowchart LR
  A[Excel/CSV<br/>gündəlik OEE + dayanma qeydləri] --> B[Aşkarlama<br/>Python statistika]
  B --> C[Sİ agenti<br/>GPT-OSS-120B · 4 alət]
  C --> D[Müstəqil auditor<br/>HAL-X THX-02]
  D --> E[3 cavab · iş tapşırığı<br/>gündəlik vəziyyət · chat]
```

| Qat | Nə edir | Niyə belə |
|---|---|---|
| **Aşkarlama** (Python) | OEE son 10 iş gününün medianından ≥20 faiz bəndi aşağı düşəndə həmin gün **qırmızı gün** sayılır. Bir avadanlıqda 7 gündə ≥5 plansız dayanma olarsa və bu, normanın ≥2 qatıdırsa, **diqqət siqnalı** yaranır. | Rəqəmləri LLM yox, riyaziyyat hesablayır. |
| **Sİ agenti** (Groq `openai/gpt-oss-120b`) | 4 aləti var və hamısı yalnız oxuyur. Hansı aləti çağıracağına özü qərar verir, hipotezləri təsdiq və ya rədd edir. | Agent hər dəfə yolu özü seçir, sabit skript kimi işləmir. |
| **Sübut yoxlaması** | Hər iddia real dayanma qeydinə bağlanır, tapılmayan ID-lər Python tərəfindən silinir. | Uydurmanın qarşısını alır. |
| **Müstəqil auditor** (HAL-X THX-02) | Azərbaycan istehsalı olan qərar modelidir. Hər səbəbi sübutlarla müqayisə edib ehtimal verir. | "Biri yazır, digəri yoxlayır" prinsipi. |
| **Qeydlərin tərcüməsi** | Yunanca operator qeydləri sahə lüğəti ilə əvvəlcədən Azərbaycan dilinə çevrilib. | Qarışıq dilli real jurnallarla işləyə bilmək. |

**Etibarlılıq:** Groq limitə düşəndə sistem əvvəl digər açarlara, sonra ehtiyat modellərə keçir. Bir sorğu ən çox 25 saniyə gözləyir.
**Demo rejimi:** "Araşdır" düyməsi standart olaraq əvvəlcədən yaradılmış nəticəni addım-addım oynadır (`mode=replay`). Canlı araşdırma üçün `mode=live` işlədilir. Chat həmişə canlıdır.

## Nəticələr (real data üzərində)
- **15 oktyabr:** OEE 66%-dən 14%-ə düşüb. Agent səbəbi tapır: Kəsicinin konveyerinin dəyişdirilməsi, 277 dəqiqə dayanma. HAL-X bu səbəbi 87% ilə təsdiqləyir.
- **Diqqət siqnalı:** proqnoz modeli deyil, sadə statistik qaydadır. Keçmiş data üzərində sınaqda 15 siqnaldan 3-ü həmin avadanlıqda 7 gün ərzində baş verən qəzadan əvvəl gəlib.
- **Xərc:** bir araşdırma ~$0.004 tutur. Modellər açıqdır və zavodun öz serverində də işləyə bilər.

## Texnologiyalar
Python 3.11 · pandas · FastAPI · pydantic · Next.js 16 · TypeScript · Tailwind · Recharts · Groq (GPT-OSS-120B, Qwen, GPT-OSS-20B ehtiyat) · HAL-X THX-02 · pytest (51 test)

## Layihənin quruluşu
```
detect.py      aşkarlama: qırmızı günlər, diqqət siqnalları
tools.py       agentin yalnız oxuyan alətləri
agent.py       agent dövrü, chat, gündəlik vəziyyət, cache
verifier.py    HAL-X THX-02 auditoru
llm.py         Groq: açar və model keçidi, 25 saniyə limiti
api.py         FastAPI (SSE axını)
web/           Next.js UI
cache/         demo üçün hazır araşdırmalar
data/          real zavod datası (CC BY 4.0)
tests/         pytest
```

## İşə salmaq
```bash
pip install -r requirements.txt
cp .env.example .env          # LLM_API_KEYS=<groq açarları, vergüllə>
uvicorn api:app --port 8000
cd web && npm install && npm run build && npm run start   # http://localhost:3000
```
Python serveri olmadan statik demo da var: `NEXT_PUBLIC_STATIC=1` (bax `web/vercel-README.md`). Testlər belə işə salınır: `python -m pytest -q tests`.

## Növbəti addımlar
- Real Azərbaycan zavodunda pilot, MES-dən canlı data ilə.
- Yeni data mənbələri, hər biri agent üçün bir yeni alət olacaq: avadanlıq pasportu (istismar müddəti, son təmir), təchizat və sifariş statusu, növbə təhvil qeydləri.
- Zavodun öz serverində işləmə (on-prem) və rol əsaslı giriş.

## Data
P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd. *"Overall Equipment Effectiveness and Downtime datasets in Heavy Clay production line"*: https://zenodo.org/records/17855209 (CC BY 4.0).

---
Müəllif: **Kazım Məmmədli**, Sənaye 4.0 Hakatonu 2026 (4SİM)
