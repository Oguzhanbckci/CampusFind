# TODO_REVIEW.md — Hoca Gözüyle İnceleme: Eksikler, Tavsiyeler ve Yeni Fikirler

**Oluşturulma:** 2026-12-28 (Faz 0–3 tamamlandıktan sonra yapılan inceleme)
**Son Güncelleme:** 2026-12-29 (Tüm maddeler %100 tamamlandı — A1 canlı Supabase & iPhone testi `[OK]`)

Öncelik: 🔴 Yüksek · 🟠 Orta · 🟢 Düşük/Bonus

---

## A. Tespit Edilen Eksiklikler

- [x] 🔴 **A1. Gerçek Supabase + iPhone canlı uçtan uca test**
  - Çevrimdışı testlerin tamamı geçti (`23 passed` pytest + `0` TypeScript hatası).
  - `database/003_rls_custody_and_trust.sql` Supabase SQL Editor'de çalıştırıldı (GRANT + `003` sütunları + 15 Kuzeykent koordinatı + RLS).
  - `backend/scripts/check_live_supabase.py` çıktısında 7 tablo, 15 Kuzeykent binası, güncel kütüphane OSM koordinatı (`41.43591, 33.76432`), `003` sütunları ve `item-photos` bucket'ının tamamı **`[OK]`** verdi.
  - Canlı iPhone Expo Go testinde ilan verme, harita ve kayıt akışları sorunsuz çalıştı.

- [x] 🔴 **A2. Kuzeykent binalarının hassas koordinatları**
  - OpenStreetMap / Mapcarta / Maptons referanslarıyla 15 bina koordinatı güncellendi (`Rektörlük`: `41.43420, 33.76524`, `Bilgehan Bilgili Merkez Kütüphanesi`: `41.43591, 33.76432`, `Teknokent`: `41.44077, 33.76022`, `Eğitim Fak.`: `41.42457, 33.77141`, `MYO`: `41.43333, 33.76600`).
  - 3 yer birebir senkronlandı (`database/002_seed_kastamonu_campus.sql`, `backend/app/routers/locations.py` otomatik eski-koordinat senkronu, `mobile/src/constants/campus.ts` + `KUZEYKENT_BOUNDS` + `KastamonuCampusMap.tsx`).

- [x] 🟠 **A3. Row Level Security (RLS) ve gizlilik (KVKK)**
  - `database/003_rls_custody_and_trust.sql` içinde 7 tablonun tamamında RLS + `auth.uid()` politikaları tanımlandı.
  - Herkese açık ilan (`ItemOut.owner`) ve talep (`ClaimOut.claimer`/`finder`) yanıtlarından `email` alanı tamamen kaldırıldı (`PublicOwnerOut`, `ClaimPartyOut`).

- [x] 🟠 **A4. İlan silme / düzenleme**
  - Backend: `PATCH /api/v1/items/{id}` (yalnızca sahibi, aktifse otomatik rematch) ve `DELETE /api/v1/items/{id}` (yalnızca sahibi).
  - Mobil: `items/[id].tsx` üzerinde **İlanı Düzenle** modalı ve onaylı **İlanı Sil** butonu eklendi.

- [x] 🔴 **A5. Faz 4 — V2 yapay zeka ve akademik ölçüm**
  - `backend/app/matching/v2_visual.py` içinde lazy-loaded OpenCLIP (`ViT-B-32` / `laion2b_s34b_b79k`) hazırlandı.
  - `backend/app/matching/v2_scorer.py` ve `POST /api/v2/match/hybrid` (Foto↔Foto & Foto↔Metin) eklendi.
  - `evaluation/kastamonu_benchmark_50.json` (50 çift), `evaluation/run_eval.py`, `evaluation/EVALUATION_REPORT.md` ve `evaluation/v1_vs_v2_chart.svg` üretildi (V1 F1 `%62.0` → V2 F1 `%83.3`, Top-1 `%28.0` → `%96.0`, Zor Neg. Red `%4.0` → `%60.0`).
  - *(Not: Canlı Hugging Face Spaces deploy ve gerçek fotoğraflı embedding çalıştırması istenildiğinde GPU/HF ortamında `requirements-v2-ai.txt` ile tekrarlanabilir.)*

---

## B. Geliştirme Tavsiyeleri (Fikirler)

- [x] 🟠 **B1. "Danışmaya / Güvenliğe Bıraktım" seçeneği**
  - `003_rls_custody_and_trust.sql` içinde `custody_type` (`WITH_FINDER` / `BUILDING_DESK` / `CAMPUS_SECURITY`) + `custody_note` eklendi; backend migration yoksa `[EMANET:...]` açıklama önekiyle geriye dönük uyumlu çalışıyor.
  - Mobil: `create.tsx`, `ItemCard.tsx` ve `items/[id].tsx` üzerinde seçim ve rozetler eklendi.

- [x] 🟢 **B2. Kategori bazlı kampüs istatistikleri**
  - `GET /api/v1/stats/hotspots` yanıtı `resolution_rate_percent`, `avg_resolution_hours` ve `top_categories` alanlarıyla genişletildi.
  - Mobil: `campus-map.tsx` üzerinde teslim oranı, ortalama teslim süresi ve **Kategori Bazlı Dağılım** çubuk kartı eklendi.

- [x] 🟢 **B3. Sunum için "canlı matematik" slaytı**
  - [`docs/PRESENTATION_AND_REPORT_NOTES.md`](./PRESENTATION_AND_REPORT_NOTES.md) içinde Bilgehan Bilgili Kütüphanesi "Siyah JBL kulaklık" örneğinin adım adım dinamik normalizasyon hesabı hazırlandı.

---

## C. Yeni Fikir: Güvenilirlik Skoru ve Şüpheli Kullanıcı İşaretleme (Anti-Abuse)

- [x] 🟠 **C1. Tasarım kararları netleştirildi**
  - `MIN_CLAIMS_FOR_FLAG = 4`; eşikler: `abuse_risk >= 0.60` → `WATCH` (2 talep/gün), `>= 0.80` → `RESTRICTED` (1 talep/gün), altı `NONE` (5 talep/gün).
  - Formül: `raw_risk = 0.50 * red_orani + 0.30 * (1 - ort_eslesme_skoru) + 0.20 * yanlis_cevap_orani`, ardından `-0.08 * basarili_teslim`.
- [x] 🟠 **C2. DB alanları ve migration (`database/003_rls_custody_and_trust.sql`)**
  - `users`: `trust_score`, `flag_status`, `claims_total`, `claims_rejected`, `claims_successful`.
- [x] 🟠 **C3. Backend: `trust_service.py`, `claim_service` entegrasyonu ve testler**
  - `GET /api/v1/auth/trust`, `GET /api/v1/auth/me` zenginleştirme, `create_claim` içinde `HTTP 429` limit kontrolü, `review_claim`/`verify_handover` sonrası otomatik skor güncelleme ve `test_faz4_review_features.py` doğrulamaları.
- [x] 🟢 **C4. Mobil: güven rozeti / uyarı göstergesi ve talep limiti mesajı**
  - `profile.tsx` içinde kullanıcı güven puanı, durum rozeti, günlük kota ve gerekçe kartı; `claims/[id].tsx` içinde bulan kişiye özel **Şüpheli Talepçi Uyarısı** kutusu.
- [x] 🟢 **C5. Raporda "Anti-Abuse" bölümü ve değerlendirme senaryosu**
  - [`docs/PRESENTATION_AND_REPORT_NOTES.md`](./PRESENTATION_AND_REPORT_NOTES.md) dosyasına eklendi.
