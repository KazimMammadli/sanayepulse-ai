# Vercel-də statik demo (Python API olmadan)

Bu rejimdə UI məlumatı `public/demo/*.json` fayllarından oxuyur, "Araşdır" qırmızı günlər üçün saxlanmış nəticəni oynadır, Sİ köməkçi isə `app/api/chat` marşrutu ilə Groq-a müraciət edir. Python backend lazım deyil.

## Deploy addımları (özünüz edirsiniz: giriş və açarlar sizdədir)

1. Qovluğa keçin:
   ```bash
   cd web
   ```
2. Vercel hesabına daxil olun (brauzer açılacaq):
   ```bash
   npx vercel login
   ```
3. Layihəni bağlayın (suallara: yeni layihə yaradın, kök qovluq `./`, framework Next.js avtomatik tapılır):
   ```bash
   npx vercel link
   ```
4. Vercel panelində **Project → Settings → Environment Variables** bölməsinə iki dəyişən əlavə edin (Production və Preview üçün):

   | Ad | Dəyər |
   |----|-------|
   | `NEXT_PUBLIC_STATIC` | `1` |
   | `LLM_API_KEYS` | Groq açarları, vergüllə ayrılmış: `gsk_a,gsk_b` (Sensitive işarələyin) |

   `NEXT_PUBLIC_STATIC` build zamanı koda yazılır, ona görə deploydan **əvvəl** əlavə edin. Sonradan dəyişsəniz yenidən deploy edin. `LLM_API_KEYS` olmasa da sayt işləyir, yalnız köməkçi "Cavab hazırda əlçatmazdır" cavabı verir.
5. Production-a göndərin:
   ```bash
   npx vercel --prod
   ```
6. Yoxlama: çıxan ünvanı açın, 15 okt-u seçib "Araşdır" basın (addımlar ~3 saniyəyə oynanır), sonra sağ aşağıdakı köməkçiyə sual yazın.

## Məlumatı yeniləmək

Repo kökündən (backend mühitində): `python scripts/export_static.py`, sonra `npx vercel --prod`. Skript LLM çağırmır, `cache/*.json` və `data/` oxuyur, `web/public/demo/` yazır.

## Məhdudiyyətlər

- Araşdırma yalnız 7 qırmızı gün üçündür (`cache/`). Digər günlərdə "Bu demo versiyada araşdırma yalnız qırmızı günlər üçün mövcuddur" mesajı çıxır.
- Səhər brifinqi LLM-siz, hazır faktlardan yığılır (canlı versiyadakı kimi sərbəst mətn deyil).
- Köməkçi alətsizdir: yalnız seçilmiş günün nəticəsi, həmin günün dayanma qeydləri və ümumi cəmlər əsasında cavab verir, sübut (jurnal qeydi) siyahısı göstərmir.
- `/api/chat` ictimaidir və sizin Groq açarlarınızı işlədir; sual 500 simvol, söhbət tarixi 6 mesajla məhdudlaşdırılıb, başqa sürət limiti yoxdur.
