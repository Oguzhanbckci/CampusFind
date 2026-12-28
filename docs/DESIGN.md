# DESIGN.md — Sistem Tasarımı ve Teknik Mimari

**Proje:** Kampüs Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi  
**Hedef Platform:** Mobil (iOS + Android — React Native + Expo)  
**Bütçe / Donanım Kısıtı:** **0 TL** (kredi kartı yok) · Geliştirme: **Windows (Excalibur)** + Fiziksel Test: **iPhone (Expo Go)**

---

## 1. Veri Akışı ve Çift Yönlü Eşleştirme

1. Kullanıcı mobil uygulamadan `LOST` (Kayıp) veya `FOUND` (Bulundu) ilanı oluşturur; varsa fotoğrafı Supabase Storage (`item-photos`) bucket'ına yüklenir.
2. FastAPI backend ilanı `items` tablosuna kaydeder ve **eşleştirme motorunu çift yönlü** tetikler:
   - `LOST` ise aktif `FOUND` ilanları taranır.
   - `FOUND` ise aktif `LOST` ilanları taranır.
3. Eşik değeri (`>= 0.75`) geçen eşleşmeler `matches` tablosuna yazılır ve her iki tarafa `notifications` kaydı eklenir.
4. Supabase Realtime (`notifications` yayını) açık uygulama ekranına anında bildirim düşürür.
5. Kayıp sahibi **"Bu Benim Eşyam"** diyerek gizli doğrulama sorusunu yanıtlar → bulan kişi onaylayınca güvenli sohbet (`messages`) açılır → **6 haneli / QR teslim kodu** doğrulandığında iki ilan birden `RESOLVED` olarak kapanır.

---

## 2. Veritabanı Şeması (ER Diyagramı — 7 Tablo)

Kaynak SQL: [`database/001_schema.sql`](./database/001_schema.sql)

```mermaid
erDiagram
    USERS ||--o{ ITEMS : "opens"
    CAMPUS_LOCATIONS ||--o{ ITEMS : "located_at"
    ITEMS ||--o{ MATCHES : "lost_item_id"
    ITEMS ||--o{ MATCHES : "found_item_id"
    MATCHES ||--o{ CLAIMS : "generates"
    USERS ||--o{ CLAIMS : "claims"
    CLAIMS ||--o{ MESSAGES : "contains"
    USERS ||--o{ MESSAGES : "sends"
    USERS ||--o{ NOTIFICATIONS : "receives"
    MATCHES ||--o{ NOTIFICATIONS : "triggers"

    USERS {
        uuid id PK
        text full_name
        text email UK
        bool is_campus_verified
        timestamptz created_at
    }
    CAMPUS_LOCATIONS {
        int id PK
        text name UK
        text zone_code
        float latitude
        float longitude
    }
    ITEMS {
        uuid id PK
        uuid user_id FK
        text type "LOST | FOUND"
        text status "ACTIVE | CLAIMED | RESOLVED"
        text title
        text description
        text main_category
        text sub_category
        text color
        text brand
        int location_id FK
        date event_date
        text photo_url
        text verification_question
        vector512 image_embedding "V2 CLIP"
    }
    MATCHES {
        uuid id PK
        uuid lost_item_id FK
        uuid found_item_id FK
        float total_score
        float confidence_ratio
        jsonb score_breakdown
        text algorithm_version "v1_rule | v2_hybrid"
        text status "PENDING | DISMISSED | CONFIRMED"
    }
    CLAIMS {
        uuid id PK
        uuid match_id FK
        uuid claimer_id FK
        text verification_answer
        text status "PENDING | APPROVED | REJECTED"
        char6 handover_code
        timestamptz resolved_at
    }
    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        uuid match_id FK
        text title
        text body
        bool is_read
    }
    MESSAGES {
        uuid id PK
        uuid claim_id FK
        uuid sender_id FK
        text content
    }
```

---

## 3. Eşleştirme Algoritması (V1 → V2)

### Aşama 1: Aday Filtreleme (Ön Eleme)
- Yalnızca karşı tip (`LOST` ↔ `FOUND`) ve `status = 'ACTIVE'` ilanlar değerlendirilir.
- **Ana Kategori Geçidi:** `main_category` uyumsuzsa skor doğrudan `0.0`, karar `IGNORE` olur. *(Örn. aynı gün aynı yerde bulunan siyah cüzdan ile siyah kulaklık asla yüksek eşleşme üretmez.)*

### Aşama 2: Alt Skor Hesabı (0.0 – 1.0)

| Kriter | V1 Ağırlık | V2 Ağırlık | Hesaplama Yöntemi |
| :--- | :---: | :---: | :--- |
| **Kategori** | `0.25` | `0.20` | Alt kategori aynı = `1.0`, sadece ana kategori = `0.4`, eksik alt kategori = `0.7`, farklı ana kategori = `0.0` (geçit) |
| **Renk** | `0.20` | `0.15` | Aynı = `1.0`, yakın renk matrisi (`Siyah↔Koyu Gri: 0.65`, `Lacivert↔Mavi: 0.80`) = `0.55–0.80`, farklı = `0.0` |
| **Konum** | `0.20` | `0.15` | Haversine mesafe: aynı bina / `≤30m` = `1.0`, `≤150m` = `0.75`, `≤400m` = `0.45`, `>400m` = `0.10` |
| **Marka & Metin** | `0.15` | `0.15` | Türkçe karakter normalizasyonu + `RapidFuzz` (`ratio` + `token_set_ratio`) + eşanlamlı sözlüğü (`airpods → apple + kulaklik`) |
| **Tarih** | `0.10` | `0.10` | Bulunma kayıptan `>1` gün önceyse `0.15`; aksi halde üstel sönümleme $e^{-0.15 \cdot |\Delta \text{gün}|}$ |
| **Görsel (AI)** | `0.10` *(pasif)* | **`0.25`** | V2'de CLIP `ViT-B-32` + `pgvector`: iki foto varsa Foto↔Foto, sadece bulanın fotosu varsa Foto↔Metin kosinüs benzerliği |

### Aşama 3: Dinamik Ağırlık Normalizasyonu
Eksik alanlar (ör. bulan kişi markayı bilmiyorsa veya V1'de fotoğraf aktif değilse) gerçek bir eşleşmeyi haksız yere cezalandırmaz:

$$S = \frac{\sum_{i \in \text{mevcut}} w_i \cdot s_i}{\sum_{i \in \text{mevcut}} w_i}$$

- `confidence_ratio`, kullanılan ağırlıkların toplam baz ağırlığa oranını (ve marka eksikliğini) kullanıcıya şeffafça bildirir.
- **Karar Eşikleri:**
  - `S >= 0.75` → **`NOTIFY`** (Akıllı bildirim gönder)
  - `0.55 <= S < 0.75` → **`CANDIDATE`** (Olası eşleşmeler listesinde göster, spam yapma)
  - `S < 0.55` → **`IGNORE`**

---

## 4. Güvenlik ve Anti-Fraud Tasarımı

- **Gizli Doğrulama Sorusu:** Bulan kişi opsiyonel olarak *"Kılıfın arkasında ne sticker'ı var?"* gibi dışarıdan görülmeyen bir soru ekler.
- **Kademeli İletişim:** Doğrudan telefon numarası paylaşılmaz; sohbet yalnızca `claim.status = 'APPROVED'` olduğunda açılır.
- **Teslim Kodu (6 haneli / QR):** Fiziksel teslimde kaybeden kişi kodu gösterir; bulan kişi girdiğinde `LOST` ve `FOUND` ilanlarının ikisi birden `RESOLVED` olur.
- **Üniversite E-Postası:** `@...edu.tr` doğrulama bayrağı (`is_campus_verified`) — demo esnasında ayarlardan gevşetilebilir.
- **Anahtar Güvenliği:** `SUPABASE_SERVICE_ROLE_KEY` yalnızca FastAPI backend `.env` içinde tutulur; mobil uygulamada sadece `anon` anahtar kullanılır.

---

## 5. Mobil Ekran Haritası (6 Ekran)

1. **Giriş / Kayıt:** E-posta girişi + kampüs doğrulama rozeti.
2. **Ana Akış (Keşfet):** Kayıp / Bulundu sekmeleri, kategori ve bina filtreleri, Kampüs Haritası geçişi.
3. **İlan Oluştur:** Tip → Fotoğraf → Kategori/Renk/Marka → Kampüs Binası & Tarih → Gizli Soru.
4. **İlan Detay & Olası Eşleşmeler:** Açıklanabilir `%` skor kırılımı kartları ve **"Bu Benim Eşyam"** butonu.
5. **Doğrulama, Sohbet & Teslim:** Gizli soru cevabı, onay, uygulama içi mesajlaşma, 6 haneli teslim kodu.
6. **Bildirim Merkezi & Kampüs İstatistikleri:** Canlı bildirim listesi + en çok kayıp yaşanan bina yoğunluk özeti.

---

## 6. Risk Analizi ve 0 TL Çözümleri

| Risk | Neden? | Garantili Çözüm |
| :--- | :--- | :--- |
| Windows'tan iOS derleme | Xcode macOS ister | **React Native + Expo Go** (QR ile fiziksel iPhone'da ücretsiz çalışır) |
| Google Maps faturalandırması | API kredi kartı ister | Apple Maps (iOS) / **OpenStreetMap** + tanımlı Kampüs Binaları seçicisi |
| Kapalı uygulamada APNs push | Apple Developer `\$99/yıl` ister | Supabase Realtime + uygulama içi canlı banner + `expo-notifications` yerel bildirim |
| Okul `eduroam` ağ engeli | Cihazlar arası LAN izole olabilir | Hotspot veya `npx expo start --tunnel` + Hafta 9'da Hugging Face Spaces bulut backend |
| Ücretsiz bulut uykusu | Supabase (7 gün), HF Spaces (48 saat) | Sunum sabahı tek tık uyandırma + Excalibur üzerinde lokal B planı |
| V2 AI gecikme riski | PyTorch/CLIP ağır olabilir | Önce **V1 tam MVP** (Hafta 5) biter; V2 modüler olarak eklenir (Hafta 8) |
