# AGENTS.md — Yapay Zeka Asistanları İçin Proje Bağlamı

Bu dosya, bu depoda çalışan yapay zeka asistanlarının projeyi tek seferde doğru kavraması ve kullanıcının kısıtlarını ihlal etmeden geliştirme yapması için hazırlanmıştır.

---

## 1. Proje Kimliği
- **Adı:** Kastamonu Üniversitesi — Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi
- **Kapsam:** Yalnızca **Kastamonu Üniversitesi Kuzeykent Yerleşkesi** (15 bina/nokta, sınır kilitli harita)
- **E-Posta Kuralı:** Demo kolaylığı için tüm e-postalar kabul edilir; **`@kastamonu.edu.tr`** ve **`@ogr.kastamonu.edu.tr`** hesapları `is_campus_verified = true` (**Kastamonu Üni. Onaylı**) rozeti alır.
- **Teslim Formatı:** Canlı mobil demo (**iPhone + Expo Go** ve Windows **Android Emülatör**) + akademik proje raporu

---

## 2. Değiştirilemez Sert Kısıtlar
1. **0 TL bütçe:** Kredi kartı isteyen hiçbir servis veya API **kullanma** (Google Maps API yok, Apple Developer `\$99` hesabı yok, ücretli LLM/vision API yok).
2. **Donanım:** Geliştirme bilgisayarı **Windows (Excalibur)**, fiziksel test telefonu **iPhone (Expo Go)**. macOS / Xcode gerektiren bağımlılık ekleme.
3. **Shell ortamı:** **Windows PowerShell 5.1**. Komutlarda `&&` veya `||` kullanma; `;` kullan ve `$LASTEXITCODE` kontrol et. Pytest: `.\.venv\Scripts\python.exe -m pytest -v`.
4. **Sır güvenliği:** `.env` dosyalarına dokunma, içeriklerini yazdırma. `SUPABASE_SERVICE_ROLE_KEY` yalnızca `backend/.env` içindedir.

---

## 3. Temiz Klasör Hiyerarşisi
- `backend/app/core/` — `config.py`, `db.py` (URL normalizasyonu), `deps.py` (`is_campus_email` + JWT), `taxonomy.py`.
- `backend/app/schemas/` — Pydantic modelleri (`__init__.py`).
- `backend/app/matching/` — `v1_scorer.py`, `v2_visual.py` (Faz 4 CLIP stub).
- `backend/app/services/` — `matching_service.py`, `claim_service.py`.
- `backend/app/routers/` — `auth.py`, `locations.py` (15 Kuzeykent binası + otomatik sync), `items.py`, `notifications.py`, `claims.py`, `stats.py`.
- `mobile/src/` — `app/` (`(tabs)/{index,campus-map,create,notifications,profile}`, `auth`, `items/[id]`, `claims/[id]`), `components/{items,matching,map,notifications}/`, `constants/{campus,taxonomy}.ts`, `context/`, `services/`, `types/`.
- `database/` — `001_schema.sql`, `002_seed_kastamonu_campus.sql`, `README.md`.
- `docs/` — `PROJECT_BRIEF.md`, `DESIGN.md`, `ROADMAP.md`, `SETUP_GUIDE.md`, `API_CONTRACT.md`, `IMPLEMENTATION_GUIDE.md`.
- `evaluation/` — V1 vs V2 deney seti (`README.md`, `sample_pairs.json`).

---

## 4. Senkronizasyon ve Doğrulama Kuralları
- **İngilizce kod / Türkçe arayüz.**
- `backend/app/core/taxonomy.py` ↔ `mobile/src/constants/taxonomy.ts` senkron tutulmalıdır.
- `database/002_seed_kastamonu_campus.sql` ↔ `backend/app/routers/locations.py` ↔ `mobile/src/constants/campus.ts` (15 bina) senkron tutulmalıdır.
- Her backend değişikliğinde `python -m pytest -v`, her mobil değişiklikte `npx tsc --noEmit` sıfır hatayla geçmelidir.
- V1/Faz 3 tamamlandığına göre ağır AI paketleri (`backend/requirements-v2-ai.txt`) yalnızca Faz 4'te kurulmalıdır.

---

## 5. Mevcut Durum (Son Güncelleme: TODO_REVIEW & Faz 4 Altyapısı Tamamlandı)
- ✅ **Temiz klasör hiyerarşisi ve OSM koordinatları (A2):** 15 Kuzeykent binası OpenStreetMap/Mapcarta referanslarıyla `002_seed_kastamonu_campus.sql`, `locations.py` (otomatik drift sync) ve `campus.ts` içinde senkronlandı.
- ✅ **Güvenlik, CRUD ve Emanet (A3, A4, B1, B2):** `003_rls_custody_and_trust.sql` (RLS + emanet + güven alanları), e-posta gizleme (`PublicOwnerOut`/`ClaimPartyOut`), `PATCH`/`DELETE /api/v1/items/{id}`, emanet noktası seçici/rozeti ve kategori bazlı istatistikler tamamlandı.
- ✅ **Anti-Abuse Güvenilirlik Skoru (C1–C5):** `trust_service.py`, `GET /api/v1/auth/trust`, günlük talep limiti (`429`), profil güven kartı ve bulan kişiye özel uyarı kutusu tamamlandı.
- ✅ **V2 Hibrit CLIP & Akademik Benchmark (A5):** Lazy-loaded OpenCLIP (`v2_visual.py`), `v2_scorer.py`, `POST /api/v2/match/hybrid`, `evaluation/run_eval.py`, `kastamonu_benchmark_50.json`, `EVALUATION_REPORT.md` ve `v1_vs_v2_chart.svg` üretildi.
- ✅ **Doğrulama:** Backend `25 passed`, Mobil `npx tsc --noEmit` sıfır hata.
- ✅ **Canlı Bulut & Supabase & iPhone Doğrulaması:** `003_rls_custody_and_trust.sql` uygulandı, `check_live_supabase.py` tüm kontroller `[OK]`, **Render.com (`https://campusfind-4e31.onrender.com`, Frankfurt, 0 TL, `clip_runtime_available: true`)** canlıya alındı, iPhone Expo Go + PC Web çift cihaz otomatik eşleşme testi başarılı.
- ✅ **Final Teslim Paketi Tamamlandı:** Demo veri betiği (`backend/scripts/seed_kastamonu_demo.py`), otomatik V2 CLIP `image_embedding` → `v2_hybrid_clip` hattı, 0 TL bulut deploy rehberi (`docs/HUGGINGFACE_DEPLOY_GUIDE.md`), tam metin akademik final raporu (`docs/FINAL_PROJECT_REPORT.md`) ve 50×70 cm Proje Şenliği afişi (`docs/CampusFind_Proje_Senligi_Afis.pptx`) hazır.
