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

## 5. Mevcut Durum (Son Güncelleme: Faz 3 & Kastamonu Üni. Yapılanması Tamamlandı)
- ✅ **Temiz klasör hiyerarşisi:** Gereksiz Expo şablon dosyaları silindi, dokümanlar `docs/` altında toplandı, `backend/app/core`, `backend/app/schemas`, `mobile/src/{services,types,components/*}` mimarisi kuruldu.
- ✅ **Kastamonu Üniversitesi Kuzeykent Yerleşkesi:** 15 gerçek yerleşke binası (otomatik DB senkronizasyonlu), `@kastamonu.edu.tr` rozet kuralı ve `maxBounds` sınır kilitli OpenStreetMap/Leaflet haritası hazır.
- ✅ **Faz 0–3 Backend + Mobil tamamlandı:** Auth, fotoğraf yükleme (JPEG), ilan CRUD/filtreleme, çift yönlü otomatik V1 eşleştirme, Realtime + 12 sn fallback bildirimler, `MatchCard`, gizli sorulu sahiplik talebi (`claims`), onay sonrası Realtime sohbet (`messages`), `QR / 6 haneli` teslim kapama (`expo-camera` + `react-native-qrcode-svg`) ve `GET /api/v1/stats/hotspots`.
- 📋 **Sıradaki işler listesi:** `docs/TODO_REVIEW.md` (A1–A5 eksikler, B1–B3 tavsiyeler, C1–C5 güvenilirlik skoru / şüpheli kullanıcı işaretleme). Yeni oturumda önce bu dosyayı oku ve maddeleri sırayla işle.
- ⏭️ **Sıradaki Adım:** **Faz 4** — CLIP (`ViT-B-32`) + `pgvector` görsel benzerlik (`v2_visual.py`), `evaluation/` altında 40–60 Kastamonu senaryosuyla **V1 vs V2** akademik deney/grafikleri, Hugging Face Spaces deploy ve proje raporu.
