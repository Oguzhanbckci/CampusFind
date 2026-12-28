# docs/IMPLEMENTATION_GUIDE.md — Faz Faz Teknik Uygulama ve AI Prompt Rehberi

Bu doküman, projenin **kalan fazlarının (Faz 1 → Faz 4) tam olarak nasıl yapılacağının** teknik kaydıdır. Her fazda oluşturulacak dosyalar, veri akışı, doğrulama adımları ve yapay zeka asistanına doğrudan yapıştırabileceğin **başlangıç promptu** yer alır.

---

## Faz 1 — Auth, İlan Oluşturma, Fotoğraf Yükleme ve Ana Akış (Hafta 2–3)

### Hedef
Kullanıcının giriş yapabilmesi, kameradan/galeriden fotoğraf seçip Kayıp veya Bulundu ilanı oluşturabilmesi ve ilanları filtreleyerek listeleyebilmesi.

### Oluşturulacak / Güncellenecek Dosyalar
- **Backend (`backend/app/`):**
  - `routers/items.py`: `POST /api/v1/items`, `GET /api/v1/items`, `GET /api/v1/items/{id}`, `PATCH /api/v1/items/{id}/status`
  - `routers/locations.py`: `GET /api/v1/locations` (`campus_locations` tablosundan)
  - `main.py`: Yeni router'ların `app.include_router(...)` ile bağlanması
- **Mobil (`mobile/src/`):**
  - `app/auth.tsx`: Supabase Auth e-posta/şifre Giriş & Kayıt ekranı (`@ogr...edu.tr` rozeti; demo modunda domain kısıtı opsiyonel)
  - `app/create.tsx`: Adım adım ilan formu (Tip → `expo-image-picker` fotoğraf → Kategori/Renk/Marka → Kampüs binası & tarih → *Bulundu ise* gizli doğrulama sorusu)
  - `app/feed.tsx` veya güncellenen `app/index.tsx`: Kayıp / Bulundu sekmeleri, kategori ve bina filtre çipleri, ilan kartları
  - `app/items/[id].tsx`: İlan detay ekranı
  - `lib/storage.ts`: Seçilen fotoğrafı `item-photos` Supabase Storage bucket'ına yükleyip `photo_url` döndüren yardımcı

### Doğrulama Kriteri
- Backend: `pytest` yeşil + Swagger `/docs` üzerinden `POST /api/v1/items` ve `GET /api/v1/items` çalışır.
- Mobil: `npx tsc --noEmit` 0 hata + iPhone Expo Go'da fotoğraf çekilip açılan ilan Supabase Table Editor'de görünür.

### AI Asistanına Yapıştırabileceğin Başlangıç Promptu
> `AGENTS.md`, `DESIGN.md`, `docs/API_CONTRACT.md` ve `docs/IMPLEMENTATION_GUIDE.md` dosyalarını oku. Şimdi Faz 1'i uygula: Supabase Auth giriş/kayıt, `item-photos` fotoğraf yükleme, backend `items` ve `locations` uç noktaları ile mobil İlan Oluşturma ve Ana Akış (Keşfet) ekranlarını kur.

---

## Faz 2 — Çift Yönlü Otomatik Eşleştirme ve Akıllı Bildirim (Hafta 4–5 · MVP)

### Hedef
Yeni bir ilan kaydedildiği anda karşı tipteki aktif ilanların otomatik taranması, eşleşmelerin veritabanına yazılması ve karşı cihaza **anında `%` skorlu bildirim** düşmesi.

### Oluşturulacak / Güncellenecek Dosyalar
- **Backend (`backend/app/`):**
  - `services/matching_service.py`:
    - Yeni ilan `LOST` ise aktif `FOUND`, `FOUND` ise aktif `LOST` ilanlarını çeker.
    - Her aday için `score_pair_v1(...)` çalıştırır.
    - `total_score >= 0.55` olanları `matches` tablosuna `upsert` eder (`score_breakdown` JSONB dahil).
    - `total_score >= 0.75` (`NOTIFY`) olanlar için her iki kullanıcının `notifications` tablosuna kayıt ekler.
  - `routers/items.py`: `POST /api/v1/items` içinde kayıt sonrası `run_matching_for_item(item_id)` çağrısı.
  - `GET /api/v1/items/{id}/matches`: İlanın açıklanabilir eşleşme listesini döner.
- **Mobil (`mobile/src/`):**
  - `components/MatchCard.tsx`: `%` skor, güven oranı, karar rozeti (`Yüksek Eşleşme` / `Olası Eşleşme`) ve kırılım satırları.
  - `app/notifications.tsx`: Bildirim merkezi ekranı (okundu/okunmadı).
  - `hooks/useNotificationsRealtime.ts`: `supabase.channel(...)` ile `public.notifications` `INSERT` olaylarına abone olur + `expo-notifications` ile yerel bildirim banner'ı gösterir.

### Doğrulama Kriteri (Ara Sunum Milestone)
- Bir cihazdan *"Siyah JBL kulaklık"* (Kayıp), diğer cihazdan *"Kütüphanede siyah kablosuz kulaklık"* (Bulundu) açıldığında saniyeler içinde `%75+` bildirim düşer.

### AI Asistanına Yapıştırabileceğin Başlangıç Promptu
> `AGENTS.md`, `DESIGN.md` ve `docs/IMPLEMENTATION_GUIDE.md` dosyalarını oku. Faz 2'yi uygula: ilan kaydı sonrası çift yönlü otomatik V1 eşleştirme servisini (`matches` + `notifications`), `GET /api/v1/items/{id}/matches` ucunu, `MatchCard` bileşenini ve Supabase Realtime + yerel bildirim hook'unu ekle.

---

## Faz 3 — Güvenli Doğrulama, Sohbet, QR Teslim ve Kampüs Haritası (Hafta 6–7)

### Hedef
Sahiplik dolandırıcılığını önleyen tam teslim döngüsü ve API anahtarsız (0 TL) kampüs haritası + yoğunluk istatistikleri.

### Oluşturulacak / Güncellenecek Dosyalar
- **Backend (`backend/app/`):**
  - `routers/claims.py`:
    - `POST /api/v1/claims` (gizli doğrulama sorusuna yanıtla talep açma)
    - `PATCH /api/v1/claims/{id}/review` (onaylandığında rastgele 6 haneli `handover_code` üretimi)
    - `POST /api/v1/claims/{id}/handover` (kod doğrulandığında `claims.status`, `lost_item.status` ve `found_item.status` → `RESOLVED`)
  - `routers/stats.py`: `GET /api/v1/stats/hotspots` (bina bazlı kayıp sayısı ve eşleştirme oranı)
- **Mobil (`mobile/src/`):**
  - `app/claims/[id].tsx`: Talep inceleme, onay sonrası Realtime sohbet (`public.messages`), `react-native-qrcode-svg` ile QR gösterme ve `expo-camera` ile QR / 6 haneli kod okutarak teslim kapama.
  - `app/campus-map.tsx`: **`react-native-webview` + Leaflet + OpenStreetMap** (Google Maps API yok, 0 TL!) ile bina seçici ve yoğunluk işaretçileri.

### AI Asistanına Yapıştırabileceğin Başlangıç Promptu
> `AGENTS.md`, `DESIGN.md` ve `docs/IMPLEMENTATION_GUIDE.md` dosyalarını oku. Faz 3'ü uygula: `claims` ve `stats` router'larını, onaylı Realtime sohbeti, `react-native-qrcode-svg` + `expo-camera` QR teslim akışını ve `react-native-webview` + OpenStreetMap (0 TL) kampüs haritasını ekle.

---

## Faz 4 — V2 CLIP Görsel Benzerlik, Deney ve Hugging Face Deploy (Hafta 8–10)

### Hedef
Görsel yapay zeka (`CLIP ViT-B-32` + `pgvector`) katmanını ekleyip V1 ile V2'yi akademik metriklerle karşılaştırmak ve servisi internette yayınlamak.

### Yapılacaklar
1. `backend/requirements-v2-ai.txt` bağımlılıklarını aktifleştirip `app/matching/v2_visual.py` içinde `VisualMatcher.encode_image` ve `encode_text` metotlarını `open_clip` (`ViT-B-32`) ile doldur.
2. Fotoğraf yüklendiğinde 512-boyutlu vektörü `items.image_embedding` sütununa kaydet.
3. Hibrit skorlayıcıyı (`v2_scorer.py`) ekle:
   - İki foto varsa → **Foto↔Foto** kosinüs benzerliği.
   - Sadece bulanın fotosu varsa → **Foto↔Metin** kosinüs benzerliği.
   - V2 ağırlıkları: `category=0.20, color=0.15, location=0.15, brand_text=0.15, date=0.10, photo=0.25`.
4. `evaluation/run_eval.py` script'ini yaz; 40–60 Türkçe senaryoda **V1 vs V2** Top-1, Top-3, Precision, Recall, F1 tablo ve grafiklerini üret.
5. `backend/Dockerfile` ile **Hugging Face Spaces (Free CPU, 16 GB RAM)** deploy et ve `mobile/.env` `EXPO_PUBLIC_API_URL` değerini Space URL'sine çevir.

### AI Asistanına Yapıştırabileceğin Başlangıç Promptu
> `AGENTS.md`, `DESIGN.md`, `evaluation/README.md` ve `docs/IMPLEMENTATION_GUIDE.md` dosyalarını oku. Faz 4'ü uygula: `v2_visual.py` içine CLIP (`ViT-B-32`) embedding ve Foto↔Foto / Foto↔Metin hibrit skorlayıcısını ekle, `evaluation/run_eval.py` ile V1 vs V2 metriklerini karşılaştır.
