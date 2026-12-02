# SənayePulse AI — İcra Planı v2 (1 Dekabr 2026 axşam)

> Bu fayl `../HACK4SENAYE_2026_MASTER_PLAN.md`-ni əvəz edir. Köhnə faylı yalnız fon üçün oxu.

## 1. Kontekst
- **Track 05 — Göstəricinin niyə pisləşdiyini gec anlamaq.** Proqram dəyişiklikləri işarələyir və 3 suala cavab verir: *Nə baş verdi? Mümkün səbəb nədir? Nəyi yoxlamaq lazımdır?*
- Təşkilatçının məqsədi: **"sadə süni intellekt köməkçisinin işlək nümunəsi"**. Mürəkkəb platforma yox.
- Data: təşkilatçı vermir. Sintetik və ya internetdən hazır data istifadə olunur.
- Meyarlar: İnnovativlik, Tətbiq imkanları, Texniki əsaslandırma, Praktik dəyər.
- Fərqlənmə: Track 04 *reaktivdir* (insan soruşur). Bizim həll **proaktivdir**: sistem özü görür, özü araşdırır, özü xəbər verir.

## 2. Günün proqramı (Agenda)
| Vaxt | |
|---|---|
| 09:00–10:00 | Qeydiyyat, açılış. **09:45 — qaydalar və təhvil tələbləri elan olunur** |
| 10:00–11:00 | Sİ agentləri üzrə masterklass (API/alət verilsə, burada) |
| **11:30–13:00** | **İş (90 dəq)** |
| 13:00–14:00 | Nahar |
| **14:00–17:00** | **İş (180 dəq). Mentorlar gedişatda qiymətləndirir → 14:00-da işləyən nəsə olsun** |
| **16:55–17:00** | **Təhvil bağlanır** (biz 16:45-də yükləyirik) |
| 17:35+ | Təqdimat: ~3 dəq + 1 dəq sual |

## 3. Data — real zavod (Zenodo, CC BY 4.0)
**"Overall Equipment Effectiveness and Downtime datasets in Heavy Clay production line"** — P. Ntoas, University of Cyprus / Kakoyiannis Bricks Ltd. https://zenodo.org/records/17855209 — **slaydda mənbə göstərilməlidir.**

- `data/OEEdataset.csv` — 62 iş günü (22.09–18.12.2025), gündəlik OEE, Availability, Performance, Quality, planlı/plansız dayanma (san), say. 3 sonuncu sətir boşdur → `dropna(subset=["OEE"])`. Tarix `%m/%d/%y`.
- `data/DowntimeDataset.csv` — 635 dayanma hadisəsi: `Date, Productcode, StopGroup (FAILURE/MATERIALS/OPERATIONAL/SETUPS-CHANGEOVERS), Stop, StopType (Unplanned / Planned - Included in OEE / Planned - Not included in OEE), StopLocation, ExtraText (operator qeydi, yunanca/ingiliscə), StopStartTime, StopEndTime, StopDuration(min)`. ID yoxdur → yükləyəndə `EVT-001…` əlavə et.
- Yoxlanılıb: OEE faylındakı plansız dayanma = jurnaldakı cəm (korrelyasiya 1.0).
- `*_afterLSS.csv` — Lean Six Sigma-dan sonrakı dövr (2026 yan–apr). Lazım deyil; vaxt qalsa "əvvəl/sonra".

### Demo hekayələri (real datada tapılıb)
1. **CUTTER — 15 okt, OEE 14%.** 3 okt "CONVAYOR PROBLEM" (4 dəq) → 6 okt məftil nasazlığı → 9 okt 7 dayanma ("2-ci məftil düz kəsmir", alarm) → 14 okt məftil → **15 okt konveyer dəyişdirildi, 277 dəq.** 12 gün əvvəldən siqnallar.
2. **HACKING STATION — 3 okt, OEE 34%.** 23–29 sen: "sensor (göz)", "itələyici vaqonu tutmur" təkrarlanır → **3 okt itələyici barda pnevmatik nasazlıq (kart + klapan dəyişdi), 186 dəq.**
3. **DRYER — noyabr.** 18, 19, 24, 27 noy: "çıxış konveyeri 5-6 xəttində sürüşür" → 26 noy zəncir qırılır.

**Dürüstlük:** "Əvvəlki siqnal = səbəb" sübut deyil. Agent bunu **"təkrarlanan xəbərdarlıq siqnalı"** kimi təqdim edir. Tək xətdir → kontrol qrupu = **zaman müqayisəsi** (əvvəlki həftələrin eyni göstəricisi). Xammal partiyası jurnalı yoxdur.

## 4. Arxitektura (sadə)
```
CSV → [Python: aşkarlama] → işarələnmiş günlər
                ↓ (istifadəçi və ya sistem günü seçir)
      [Agent dövrü: Gemini + alətlər, max 6 addım]  ←→  tools.py (read-only, pandas)
                ↓
      [Yekun JSON: 3 sual + Work Order] → Python sübut ID yoxlaması → Streamlit
```

### Python aşkarlama (rəqəmlərin hamısı burada)
- **Pis gün:** OEE əvvəlki 10 iş gününün medianından kəskin aşağı (məs. ≥ 0.15 bənd və ya birtərəfli robust z ≤ −3.5). Həddi sabah datada tənzimlə ki, 3 hekayə tutulsun və saxta siqnal az olsun.
- **Erkən siqnal:** hər `StopLocation` üçün son 7 gündə plansız hadisə sayı / dəqiqəsi əvvəlki dövrdən artırsa → sarı.
- Planlı dayanmalar (`StopType != Unplanned`) səbəb analizinə daxil edilmir.

### Agent alətləri (`tools.py`)
1. `get_kpi(start_date, end_date)` → günlük OEE/A/P/Q + dayanma dəqiqələri.
2. `get_downtime_events(date, location=None)` → həmin günün plansız hadisələri (`EVT-id`, yer, səbəb, qeyd, dəqiqə).
3. `find_recurring_signals(location, before_date, days=14)` → həmin yerdə əvvəlki günlərin hadisələri (erkən siqnallar).
4. `compare_with_baseline(date)` → həmin günün göstəriciləri vs əvvəlki 10 günün medianı (zaman kontrolu).

### Agent dövrü
- Sistem promptu: "Sən zavod mühəndisi köməkçisisən. Yalnız alət nəticələrinə əsaslan. Rəqəm hesablamırsan, alətdən götürürsən. Yunanca qeydləri Azərbaycan dilinə tərcümə edib izah et."
- Dövr: model alət çağırır → Python icra edir → nəticə `function_result` ilə qayıdır → … → model "kifayətdir" deyənə qədər (max 6).
- Yekun: alətsiz son çağırış, `response_format` Pydantic sxemi ilə:
  ```python
  class Cause(BaseModel):
      title: str; reasoning: str; evidence_ids: list[str]; status: Literal["təsdiqləndi", "rədd edildi", "ehtimal"]
  class Result(BaseModel):
      what_happened: str; causes: list[Cause]; checklist: list[str]; responsible: str; priority: Literal["Təcili", "Planlı", "Müşahidə"]
  ```
- Python: `evidence_ids` alət nəticələrində olmayan ID-ləri atır.
- Hər addım `st.status` içində canlı görünür (bu, demonun ürəyidir).

### Offline sığorta
3 demo hekayəsinin uğurlu agent izini `cache/<tarix>.json`-a yaz. API xətası olsa, izi addım-addım oynat (UI-da "cache" nişanı).

## 5. Saat-saat plan (2 Dekabr)
| Vaxt | Çıxış |
|---|---|
| 09:45 | Qaydaları dinlə. Təhvil formatını yaz. |
| 10:00–11:00 | Masterklass. API açarı verilsə qeyd et. |
| **11:30–12:15** | `tools.py` + aşkarlama funksiyaları; terminalda 3 hekayə işarələnir. |
| **12:15–13:00** | `agent.py` dövrü; terminalda 15 okt üçün tam araşdırma işləyir. |
| 13:00–14:00 | Nahar (5–10 dəq: cache-ləri yaz). |
| **14:00–15:15** | Streamlit: OEE qrafiki + qırmızı/sarı nöqtələr, gün seçimi, canlı agent addımları, 3 sual blokları, Work Order. **Mentorlar gəlir — işləyən versiya göstər.** |
| **15:15–16:00** | 3 hekayəni yoxla, cache, cilalama. **16:00 — FEATURE FREEZE.** |
| **16:00–16:40** | 4–5 slayd + 2 dəfə xronometrlə məşq. Ekran videosu (ehtiyat). |
| **16:40–16:45** | **Təhvil.** |

## 6. Kəsilənlər (köhnə plandan)
Isolation Forest, EWMA+CUSUM ikilisi, Groq fallback, React/Tailwind/SSE, `@xyflow` səbəb ağacı, Auto-Schema Mapper, sintetik 4-cədvəlli generator, "Popperian"/"Neuro-simvolik" terminləri, LLM confidence balı, uydurma AZN rəqəmləri, chat (vaxt qalsa son 15 dəq).

## 7. Pitch (3 dəq)
1. **Problem (30 s):** Kərpic zavodu, 15 oktyabr: OEE 14%-ə düşür. Siqnallar 12 gün əvvəldən jurnalda idi — heç kim birləşdirmədi.
2. **Həll (30 s):** Proaktiv Sİ köməkçisi: özü görür, özü araşdırır, 3 suala cavab verir.
3. **Canlı demo (90 s):** Qrafikdə qırmızı nöqtə → klik → agent addımları (jurnal, əvvəlki siqnallar, yunanca qeydlərin tərcüməsi) → 3 cavab + yoxlama siyahısı.
4. **Niyə etibarlı (20 s):** Rəqəmləri Python hesablayır, model yalnız araşdırır və izah edir; hər iddia jurnal ID-si ilə.
5. **Dəyər (10 s):** Real zavod datası; istənilən MES/Excel ixracı ilə işləyir. Mənbə: Zenodo, CC BY 4.0.

## 8. Bu gecə — vəziyyət
- [x] Cursor quraşdırıldı (`~/Applications/Cursor.AppImage`, tətbiqlər siyahısında)
- [x] `aiml`: google-genai 3.6.1, streamlit 1.67, openpyxl, pytest
- [x] Skelet: `app.py` (OEE qrafiki), `.streamlit/config.toml`, `test_gemini.py`, `AGENTS.md`, git init
- [x] Real data `data/` qovluğunda, yoxlanılıb
- [ ] **Gemini API açarı → `.env`, sonra `python test_gemini.py`**
- [ ] HackathonHost təhvil formasına bax
- [ ] Yuxu
