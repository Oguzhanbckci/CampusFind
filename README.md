# Kastamonu Üniversitesi — Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi

**Kastamonu Üniversitesi Kuzeykent Yerleşkesi** için geliştirilmiş; **Kayıp** ve **Bulundu** ilanlarını yapılandırılmış alanlar, gerçek yerleşke içi mesafe, Türkçe metin benzerliği ve (Faz 4'te) görsel yapay zeka ile **otomatik eşleştirip anlık bildirim gönderen**, sınır kilitli interaktif harita destekli ve **0 TL** maliyetli mobil platform.

---

## Temel Özellikler (Faz 0–4 Tamamlandı)
1. **Kuzeykent Yerleşkesi Sınır Kilitli Harita (0 TL OpenStreetMap):** OSM/Mapcarta referanslı 15 gerçek fakülte, kütüphane, yemekhane, spor tesisi, MYO, Teknokent ve ring durağı; `İlan Ver` ekranında haritadan bina seçimi, **Kayıp Yoğunluğu (Hotspot)** halkaları, **teslim oranı**, **ortalama teslim süresi** ve **kategori bazlı dağılım**.
2. **Çift Yönlü Otomatik Eşleştirme (V1 & V2 Hibrit):** Eksik alanlara dayanıklı dinamik ağırlık normalizasyonu, kategori geçidi, Haversine mesafe, yakın renk matrisi, `RapidFuzz` + eşanlamlı sözlüğü, açıklanabilir `%` skor kırılımı ve lazy-loaded OpenCLIP (`POST /api/v2/match/hybrid`).
3. **Akıllı Bildirim Merkezi:** Supabase Realtime + 12 saniyelik yedek yoklama + uygulama içi canlı banner + `expo-notifications` yerel bildirim.
4. **Güvenli Teslim (Anti-Fraud) & Emanet Noktası:** *"Eşya Bende / Bina Danışmasına Bıraktım / Kampüs Güvenliğine Bıraktım"* seçeneği, gizli doğrulama sorusu → onay sonrası uygulama içi güvenli sohbet (`messages`) → **`QR kod` / 6 haneli teslim kodu** (`expo-camera` + `react-native-qrcode-svg`) ile iki ilanı birden `RESOLVED` kapatma.
5. **Anti-Abuse Güvenilirlik Skoru & KVKK Güvenliği:** Ardışık reddedilen ve yanlış yanıtlı talepleri izleyen (`NONE` → `WATCH` → `RESTRICTED`, günlük kota) güven puanı motoru; `003_rls_custody_and_trust.sql` RLS politikaları ve herkese açık yanıtlarda e-posta gizleme.
6. **Kastamonu Üniversitesi E-Posta Rozeti:** Demo kolaylığı için tüm e-postalar kabul edilir; `@kastamonu.edu.tr` ve `@ogr.kastamonu.edu.tr` hesapları otomatik **`Kastamonu Üni. Onaylı`** rozeti alır.

---

## Proje Klasör Hiyerarşisi

```text
kampus-kayip-esya/
├── README.md                        # Proje özeti ve hızlı başlangıç
├── AGENTS.md                        # AI asistanları için bağlam ve kurallar
├── backend/                         # Python 3.11 + FastAPI
│   ├── app/
│   │   ├── core/                    # config.py, db.py, deps.py, taxonomy.py
│   │   ├── schemas/                 # Pydantic istek/yanıt şemaları
│   │   ├── matching/                # v1_scorer.py ve v2_visual.py (Faz 4)
│   │   ├── services/                # matching_service.py, claim_service.py
│   │   └── routers/                 # auth, locations, items, notifications, claims, stats
│   ├── tests/                       # pytest test paketi (V1, Faz 1, Faz 2, Faz 3)
│   ├── Dockerfile                   # Hugging Face Spaces (port 7860)
│   ├── requirements.txt
│   └── README.md
├── mobile/                          # React Native + Expo SDK 58 (TypeScript)
│   ├── src/
│   │   ├── app/                     # _layout, auth, items/[id], claims/[id], (tabs)/*
│   │   ├── components/              # items/, matching/, map/, notifications/
│   │   ├── constants/               # campus.ts (15 Kuzeykent binası), taxonomy.ts
│   │   ├── context/                 # AuthContext, NotificationsContext
│   │   ├── services/                # api.ts, supabase.ts, localNotifications.ts
│   │   └── types/                   # api.types.ts, css.d.ts
│   ├── app.json
│   ├── package.json
│   └── README.md
├── database/                        # Supabase PostgreSQL + pgvector SQL dosyaları
│   ├── 001_schema.sql
│   ├── 002_seed_kastamonu_campus.sql
│   └── README.md
├── docs/                            # Tüm proje dokümantasyonu
│   ├── PROJECT_BRIEF.md
│   ├── DESIGN.md
│   ├── ROADMAP.md
│   ├── SETUP_GUIDE.md
│   ├── API_CONTRACT.md
│   └── IMPLEMENTATION_GUIDE.md
└── evaluation/                      # V1 vs V2 akademik deney seti (Faz 4)
```

---

## Hızlı Başlangıç (Bulut API + iPhone Expo Go / Lokal Geliştirme)

- **Canlı Bulut API (Render.com — 0 TL, Frankfurt):** `https://campusfind-4e31.onrender.com`  
  Sağlık kontrolü: `https://campusfind-4e31.onrender.com/health` · Swagger UI: `https://campusfind-4e31.onrender.com/docs`

### 1. Lokal Backend (İsteğe Bağlı — Bulut Zaten Aktif)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- Sağlık kontrolü: `http://localhost:8000/health` · Swagger UI: `http://localhost:8000/docs`
- Testler: `.\.venv\Scripts\python.exe -m pytest -v`
- Sunumluk demo verisi: `.\.venv\Scripts\python.exe scripts\seed_kastamonu_demo.py` (temizlemek için `--clean`)

### 2. Mobil (iPhone Expo Go)
```powershell
cd mobile
npx expo start -c
```
- Kurulum ve `.env` rehberi için [`docs/SETUP_GUIDE.md`](./docs/SETUP_GUIDE.md).

---

## Doküman Haritası

- [`docs/PROJECT_BRIEF.md`](./docs/PROJECT_BRIEF.md) — Proje fikri, akademik özgünlük ve jüri sunum soru-cevap rehberi
- [`docs/SETUP_GUIDE.md`](./docs/SETUP_GUIDE.md) — Sıfırdan kurulum, `.env`, iPhone Expo Go ve HF Spaces rehberi
- [`docs/DESIGN.md`](./docs/DESIGN.md) — ER diyagramı, V1/V2 matematiksel formüller, güvenlik ve risk analizi
- [`docs/ROADMAP.md`](./docs/ROADMAP.md) — Hafta 1–10 işaretlenebilir yol haritası
- [`docs/TODO_REVIEW.md`](./docs/TODO_REVIEW.md) — İnceleme sonrası eksikler, tavsiyeler ve güvenilirlik skoru takip listesi (%100 tamamlandı)
- [`docs/PRESENTATION_AND_REPORT_NOTES.md`](./docs/PRESENTATION_AND_REPORT_NOTES.md) — Canlı matematik slaytı (B3), Anti-Abuse rapor bölümü (C5) ve V1 vs V2 özeti
- [`docs/FINAL_PROJECT_REPORT.md`](./docs/FINAL_PROJECT_REPORT.md) — Tam metin akademik final proje raporu (TR/EN özet, mimari, formüller, deney sonuçları)
- [`docs/HUGGINGFACE_DEPLOY_GUIDE.md`](./docs/HUGGINGFACE_DEPLOY_GUIDE.md) — 0 TL Hugging Face Spaces (Docker + CPU OpenCLIP) 7/24 bulut deploy rehberi
- [`evaluation/EVALUATION_REPORT.md`](./evaluation/EVALUATION_REPORT.md) — 50 Kastamonu senaryosuyla V1 vs V2 akademik değerlendirme raporu ve SVG grafik
- [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md) — Tüm REST uç noktaları ve Realtime kanalları
- [`docs/IMPLEMENTATION_GUIDE.md`](./docs/IMPLEMENTATION_GUIDE.md) — Faz bazlı teknik uygulama ve AI prompt rehberi
- [`backend/README.md`](./backend/README.md) · [`mobile/README.md`](./mobile/README.md) · [`database/README.md`](./database/README.md) · [`evaluation/README.md`](./evaluation/README.md)
