# Kastamonu Üniversitesi — Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi

**Kastamonu Üniversitesi Kuzeykent Yerleşkesi** için geliştirilmiş; **Kayıp** ve **Bulundu** ilanlarını yapılandırılmış alanlar, gerçek yerleşke içi mesafe, Türkçe metin benzerliği ve (Faz 4'te) görsel yapay zeka ile **otomatik eşleştirip anlık bildirim gönderen**, sınır kilitli interaktif harita destekli ve **0 TL** maliyetli mobil platform.

---

## Temel Özellikler (Faz 0–3 Tamamlandı)
1. **Kuzeykent Yerleşkesi Sınır Kilitli Harita (0 TL OpenStreetMap):** 15 gerçek fakülte, kütüphane, yemekhane, spor tesisi, MYO, Teknokent ve ring durağı; `İlan Ver` ekranında haritadan bina seçimi ve **Kayıp Yoğunluğu (Hotspot)** halkaları.
2. **Çift Yönlü Otomatik Eşleştirme (V1):** Eksik alanlara dayanıklı dinamik ağırlık normalizasyonu, kategori geçidi, Haversine mesafe, yakın renk matrisi, `RapidFuzz` + eşanlamlı sözlüğü ve **açıklanabilir `%` skor kırılımı**.
3. **Akıllı Bildirim Merkezi:** Supabase Realtime + 12 saniyelik yedek yoklama + uygulama içi canlı banner + `expo-notifications` yerel bildirim.
4. **Güvenli Teslim (Anti-Fraud):** Gizli doğrulama sorusu → onay sonrası uygulama içi güvenli sohbet (`messages`) → **`QR kod` / 6 haneli teslim kodu** (`expo-camera` + `react-native-qrcode-svg`) ile iki ilanı birden `RESOLVED` kapatma.
5. **Kastamonu Üniversitesi E-Posta Rozeti:** Demo kolaylığı için tüm e-postalar kabul edilir; `@kastamonu.edu.tr` ve `@ogr.kastamonu.edu.tr` hesapları otomatik **`Kastamonu Üni. Onaylı`** rozeti alır.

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

## Hızlı Başlangıç (Windows PowerShell + iPhone Expo Go)

### 1. Backend
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- Sağlık kontrolü: `http://localhost:8000/health` · Swagger UI: `http://localhost:8000/docs`
- Testler: `.\.venv\Scripts\python.exe -m pytest -v`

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
- [`docs/TODO_REVIEW.md`](./docs/TODO_REVIEW.md) — İnceleme sonrası eksikler, tavsiyeler ve güvenilirlik skoru fikri (sıradaki işler)
- [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md) — Tüm REST uç noktaları ve Realtime kanalları
- [`docs/IMPLEMENTATION_GUIDE.md`](./docs/IMPLEMENTATION_GUIDE.md) — Faz bazlı teknik uygulama ve AI prompt rehberi
- [`backend/README.md`](./backend/README.md) · [`mobile/README.md`](./mobile/README.md) · [`database/README.md`](./database/README.md) · [`evaluation/README.md`](./evaluation/README.md)
