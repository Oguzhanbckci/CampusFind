# ROADMAP.md — 10 Haftalık Tek Kişilik Yol Haritası

Tamamlanan adımlar `[x]` ile işaretlenir. Kapsam şişmesini önlemek için **önce V1 tam çalışan MVP (Hafta 5)** hedeflenir; V2 yapay zeka (Hafta 8) bunun üzerine modüler eklenir.

---

## Faz 0: Kurulum ve İskelet (Hafta 1)
- [x] Donanım ve ortam kontrolü (`Node v26`, `Python 3.11`, `Git 2.55`)
- [x] Monorepo klasör yapısı (`mobile/`, `backend/`, `database/`, `evaluation/`, `docs/`) ve `git init`
- [x] FastAPI backend iskeleti + tüm V1 paketleri + `app/db.py` + `Dockerfile` + V1 skorlama motoru + `pytest` birim testleri
- [x] Supabase SQL şeması (`001_schema.sql`) ve demo kampüs verileri (`002_seed_demo_campus.sql`)
- [x] Expo React Native SDK 58 (TypeScript) mobil uygulama iskeleti + Faz 1–3 tüm ücretsiz paketler (`webview`, `camera`, `qrcode`, `svg`, `url-polyfill`) + Türkçe `Ana Sayfa` & `Kampüs & Sözlük` ekranları
- [x] Eksiksiz proje dokümantasyon seti (`README.md`, `PROJECT_BRIEF.md`, `SETUP_GUIDE.md`, `DESIGN.md`, `ROADMAP.md`, `AGENTS.md`, `docs/API_CONTRACT.md`, `docs/IMPLEMENTATION_GUIDE.md`, `backend/README.md`, `mobile/README.md`, `mobile/AGENTS.md`, `database/README.md`, `evaluation/README.md`)
- [x] Ücretsiz Supabase projesi açıp `001_schema.sql` + `002_seed_demo_campus.sql` çalıştırmak
- [x] `item-photos` Storage bucket oluşturmak ve `.env` dosyalarını doldurmak
- [x] iPhone'da **Expo Go** ile ilk kez uygulamayı açıp backend `/health` ve örnek eşleşme testini doğrulamak

## Faz 1: Auth ve İlan Yönetimi (Hafta 2–3)
- [x] Supabase Auth ile Giriş / Kayıt ekranı (`@ogr...edu.tr` destekli kampüs rozeti)
- [x] Backend CRUD ve Auth/Lokasyon uç noktaları (`POST /api/v1/auth/register`, `GET /api/v1/auth/me`, `GET /api/v1/locations`, `POST /api/v1/items/upload-photo`, `POST /api/v1/items`, `GET /api/v1/items`, `GET /api/v1/items/{id}`, `PATCH /api/v1/items/{id}/status`)
- [x] Adım adım İlan Oluştur ekranı + `expo-image-picker` ile fotoğraf çekip backend üzerinden Storage'a yükleme
- [x] Ana Akış (Keşfet): Kayıp / Bulundu sekmeleri, arama, kategori ve bina filtreleri, İlan Detay ve Hesabım (Benim İlanlarım) ekranları
- [x] *(İsteğe bağlı)* Kendi üniversitenin gerçek bina listesi ve koordinatlarıyla `campus_locations` güncellemek

## Faz 2: Otomatik Eşleştirme ve Akıllı Bildirim (Hafta 4–5) — 🎯 MVP / ARA SUNUM
- [x] İlan eklendiğinde backend'de çift yönlü otomatik aday taraması (`LOST ↔ FOUND`) ve idempotent `POST /api/v1/items/{id}/rematch`
- [x] `matches` ve `notifications` tablolarına otomatik kayıt yazma + bildirim merkezi API'leri (`GET /unread-count`, `PATCH /{id}/read`, `POST /read-all`)
- [x] İlan Detay ekranında **Açıklanabilir Eşleşme Kartı** (`MatchCard.tsx` + `score_breakdown` çubukları)
- [x] Supabase Realtime + 12 sn yedek yoklama + uygulama içi canlı banner (`SmartAlertBanner`) + yerel bildirim (`expo-notifications`) ve `Bildirimler` sekmesi
- [x] **Ara Sunum Milestone (Canlı Test):** iPhone + PC Web üzerinde birinden Kayıp, diğerinden Bulundu ilanı açıp `%75+` bildirim düştüğünü doğrula

## Faz 3: Güvenli Doğrulama, Sohbet, Harita ve İstatistik (Hafta 6–7)
- [x] Kastamonu Üniversitesi — Kuzeykent Yerleşkesi (15 bina) seed + otomatik senkronizasyon + `@kastamonu.edu.tr` rozeti
- [x] Temiz katmanlı klasör hiyerarşisi ve Expo şablon dosyalarının temizlenmesi
- [x] Gizli doğrulama sorusu (`verification_question`) ve **"Bu Benim Eşyam"** sahiplik talebi (`POST /api/v1/claims`)
- [x] Bulan kişi onay / ret ekranı (`PATCH /api/v1/claims/{id}/review`, kod teslim edilene kadar bulan kişiye maskeli)
- [x] Onay sonrası güvenli uygulama içi sohbet (`messages` Realtime + 6 sn yedek yoklama)
- [x] 6 haneli / QR teslim kodu (`react-native-qrcode-svg` + `expo-camera`) ile iki ilanı birden `RESOLVED` olarak kapatma
- [x] Sınır kilitli (`maxBounds`) Kuzeykent Yerleşkesi Haritası (`react-native-webview` + OpenStreetMap/Leaflet, 0 TL), haritadan bina seçici ve yoğunluk istatistikleri (`GET /api/v1/stats/hotspots`)
- [ ] **Canlı Test:** iPhone Expo Go + Android Emülatör üzerinde Harita, Doğrulama, Sohbet ve QR teslim akışını uçtan uca doğrula

## Faz 4: V2 Yapay Zeka (CLIP + `pgvector`), Değerlendirme ve Teslim (Hafta 8–10)
- [x] `backend/app/matching/v2_visual.py` içinde lazy-loaded OpenCLIP (`ViT-B-32`) modülü hazırlandı (`requirements-v2-ai.txt` kurulduğunda aktif olur)
- [x] Foto↔Foto ve Foto↔Metin kosinüs benzerliğini hibrit V2 skora dahil etme (`v2_scorer.py`, `POST /api/v2/match/hybrid`, `algorithm_version = 'v2_hybrid_clip'`)
- [x] `evaluation/` altında 50 Kastamonu senaryosu (`kastamonu_benchmark_50.json`), V1 vs V2 deney betiği (`run_eval.py`), rapor (`EVALUATION_REPORT.md`) ve grafik (`v1_vs_v2_chart.svg`) üretildi
- [x] Hoca inceleme iyileştirmeleri: OSM koordinatları (A2), RLS + KVKK e-posta gizliliği (A3), İlan Düzenle/Sil (A4), Emanet noktası (B1), Kategori istatistikleri (B2), Anti-Abuse Güvenilirlik Skoru (C1–C5) ve Sunum/Rapor Notları (B3)
- [x] Canlı ortam doğrulaması (`003_rls_custody_and_trust.sql` + `backend/scripts/check_live_supabase.py` tüm `[OK]` + iPhone Expo Go canlı testi)
- [x] Sunumluk Kastamonu Kuzeykent demo verisi betiği (`backend/scripts/seed_kastamonu_demo.py`, `--clean` destekli)
- [x] Fotoğraf yükleme ve ilan eşleştirmeye otomatik V2 CLIP `image_embedding` / `pgvector` hattı bağlandı (kurulu değilse güvenli V1 fallback)
- [x] **0 TL Bulut Deploy (Render.com Frankfurt — Canlı):** `https://campusfind-4e31.onrender.com` üzerinde hafif V1 modu (`512 MB RAM` OOM korumalı, `ENABLE_CLIP_RUNTIME=false`) yayına alındı; V2 OpenCLIP yüksek RAM/deney ortamı için modüler tutuldu
- [x] Tam metin akademik final proje raporu (`docs/FINAL_PROJECT_REPORT.md`)
- [x] 2. Tur Ürünleşme & Güvenlik Paketi (`docs/TODO_REVIEW_2.md`): Animasyonlu açılış, profil fotoğrafı + `004_storage_and_avatar.sql` Storage RLS, `"Kişi — Ürün"` Mesaj Kutusu, 3 sekmeli İlanlarım, 6 haneli kurumsal OTP rozet doğrulaması, talep iptali & 5 deneme teslim kodu kilidi

---

## Kapsam Koruma Kuralı (Tek Kişi)
- Hafta 5'e kadar **V2 yapay zekaya dokunma**; önce V1 uçtan uca taş gibi çalışsın.
- Ücretli hiçbir servis, API anahtarı veya kredi kartı isteyen paket ekleme.
- Yeni bir özellik fikri gelirse önce `ROADMAP.md` sonuna "Bonus / Gelecek Çalışmalar" olarak not al; mevcut haftanın hedefini bozma.
