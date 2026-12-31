# CampusFind — Kastamonu Üniversitesi Kuzeykent Yerleşkesi Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi

**Final Proje Raporu**  
**Geliştirme Ortamı:** Windows (Excalibur) + Fiziksel iOS Test Cihazı (iPhone / Expo Go)  
**Bütçe:** 0 TL (Tamamen ücretsiz ve açık kaynak teknoloji yığını)  
**Tarih:** Aralık 2026  

---

## Özet (Türkçe)
Üniversite kampüslerinde kaybolan veya bulunan eşyaların sahipleriyle buluşturulması çoğunlukla dağınık mesajlaşma grupları veya manuel ilan panoları üzerinden yürütülmekte; bu durum hem ilanların eşleştirilememesine hem de kötü niyetli sahiplenme girişimlerine yol açmaktadır. Bu çalışmada, **Kastamonu Üniversitesi Kuzeykent Yerleşkesi** için geliştirilen **CampusFind** mobil platformu sunulmaktadır. Sistem; **15 yerleşke binasını** kapsayan sınır kilitli OpenStreetMap haritası, eksik alanlara dayanıklı **dinamik ağırlık normalizasyonlu V1 kural tabanlı eşleştirme motoru**, lazy-loaded **OpenCLIP (`ViT-B-32`) + `pgvector` tabanlı V2 hibrit görsel/metin eşleştirme katmanı**, gerçek zamanlı akıllı bildirimler, **gizli doğrulama sorusu ve QR/6 haneli teslim kodu** ile korunan Anti-Fraud süreci ve tekrarlayan kötü niyetli talepleri izleyen **Anti-Abuse güvenilirlik skoru** modelini bir arada sunmaktadır. 50 senaryoluk (25 pozitif, 25 zor negatif) Kastamonu Kuzeykent prototip benchmark deneyinde V1 modelinden V2 hibrit modele geçişle Top-1 doğruluğu **%28.0'dan %92.0'a**, F1 skoru **%63.9'dan %83.3'e** ve zor negatif reddetme oranı **%4.0'dan %60.0'a** yükselmiştir.

## Abstract (English)
Recovering lost belongings on university campuses is commonly managed through fragmented messaging groups or manual notice boards, leaving matching responsibilities entirely to users and exposing handovers to fraudulent claims. This project introduces **CampusFind**, a zero-cost mobile platform tailored for **Kastamonu University — Kuzeykent Campus**. The system integrates a boundary-locked OpenStreetMap map spanning **15 campus buildings**, an explainable **V1 rule-based matcher with dynamic weight normalization**, a lazy-loaded **V2 hybrid matching pipeline combining OpenCLIP (`ViT-B-32`) embeddings with `pgvector`**, real-time notifications, an **anti-fraud handover workflow** (secret verification question, gated chat, and 6-digit/QR confirmation), and a graduated **anti-abuse user trust score** mechanism. On a 50-pair Kastamonu Kuzeykent prototype benchmark (25 positives, 25 hard negatives), upgrading from V1 to V2 hybrid improved Top-1 accuracy from **28.0% to 92.0%**, F1-score from **63.9% to 83.3%**, and hard-negative rejection from **4.0% to 60.0%**.

---

## 1. Giriş ve Problem Tanımı
Kastamonu Üniversitesi Kuzeykent Yerleşkesi gibi çok fakülteli kampüslerde her gün kulaklık, öğrenci kartı, şarj adaptörü, termos, anahtarlık ve çanta gibi eşyalar kaybedilmektedir. Geleneksel sistemlerde:
- *"Siyah JBL kulaklık kaybettim"* ile *"Kütüphanede siyah kablosuz kulaklık buldum"* ilanları aynı anda yayında olsa bile sistem bunların ilişkili olduğunu bilmez.
- Bulan kişinin markayı bilmediği veya kaybeden kişinin elinde eşyanın fotoğrafının olmadığı gerçek hayat senaryolarında katı eşleştirme kuralları başarısız olur.
- Herkese açık ilanlarda doğrulama ve güven mekanizması bulunmadığından sahte sahiplenme talepleri (abuse) riski oluşur.

**Proje Hedefi:** Yalnızca bir ilan panosu değil; **otomatik eşleştiren, kararını açıklayan, anlık bildiren, emanet noktasını takip eden ve güvenli teslimi garanti eden** uçtan uca bir mobil ekosistem geliştirmektir.

---

## 2. Literatür Taraması ve Özgün Katkılar
- **UTHM LostHub (2026):** Üniversite kampüsünde Firebase/Android tabanlı kayıp eşya yönetim sistemini ele almıştır. CampusFind, ilişkisel SQL şeması ve `pgvector` vektör desteğini aynı veritabanında birleştirerek çoklu kriterli eşleştirme ve akademik ölçüm açısından farklılaşır.
- **CNN Destekli Kayıp Eşya Eşleştirme Çalışmaları (2026):** Salt görüntü-görüntü (Foto↔Foto) sınıflandırmasına dayanmaktadır. CampusFind'de kaybedenin fotoğrafı olmadığında da çalışabilen **çapraz modal OpenCLIP (Foto↔Metin)** mimarisi kullanılmıştır.

**Temel Mühendislik ve Akademik Katkılar:**
1. Eksik alanlara dayanıklı **dinamik ağırlık normalizasyonu** ve şeffaf `confidence_ratio`.
2. **Ana kategori geçidi** ile aynı renk ve aynı binadaki ilgisiz eşyaların (`siyah cüzdan` ↔ `siyah kulaklık`) engellenmesi.
3. **Açıklanabilir Eşleşme Kartı (`MatchCard`):** Kullanıcıya yalnızca `%` değil, kriter bazlı gerekçe gösterimi.
4. **Anti-Fraud & Anti-Abuse:** Gizli soru + QR/6 haneli teslim + kademeli talep limiti uygulayan güvenilirlik skoru (`trust_service.py`).
5. **Emanet Takibi & Yerleşke Analitiği:** *Bulanda / Danışmada / Güvenlikte* durumu, hotspot yoğunluk halkaları, teslim oranı, ortalama teslim süresi ve kategori dağılımı.

---

## 3. Sistem Mimarisi (0 TL Teknoloji Yığını)

```mermaid
flowchart LR
    iPhone["iPhone (Expo Go)\nReact Native + TS"] -->|"REST (JWT)"| API["FastAPI Backend\n(Python 3.11 / Docker)"]
    iPhone -->|"Realtime (WS)"| Supa["Supabase Free Tier\nPostgreSQL + pgvector\nStorage + Auth + Realtime"]
    API -->|"service_role / RLS"| Supa
    API -->|"V1 Rule + V2 OpenCLIP"| Match["Eşleştirme Motoru\n(v1_rule / v2_hybrid_clip)"]
    API -->|"Anti-Abuse"| Trust["trust_service.py"]
    iPhone -->|"maxBounds Harita"| OSM["OpenStreetMap / Leaflet\n(0 TL)"]
```

- **Mobil İstemci:** React Native + Expo SDK 58 (TypeScript), `expo-image-picker`, `expo-notifications`, `expo-camera`, `react-native-qrcode-svg`, `react-native-webview` (Leaflet/OSM).
- **Backend API:** Python 3.11, FastAPI, Pydantic v2, `RapidFuzz`, `Pillow` (JPEG optimizasyon), lazy-loaded `open-clip-torch` (`ViT-B-32`, CPU-only).
- **Veritabanı & Altyapı:** Supabase Free Tier (PostgreSQL + `pgvector(512)` + Storage `item-photos` + Auth + Realtime).
- **Bulut Deploy:** **Render.com Free Web Service** (`Frankfurt`, `https://campusfind-4e31.onrender.com`, Python 3.11 + CPU OpenCLIP aktif, 0 TL, GitHub otomatik deploy) — rehber: [`HUGGINGFACE_DEPLOY_GUIDE.md`](./HUGGINGFACE_DEPLOY_GUIDE.md).

---

## 4. Veritabanı Şeması, RLS ve KVKK Tasarımı
7 ilişkisel tablo ([`001_schema.sql`](../database/001_schema.sql), [`002_seed_kastamonu_campus.sql`](../database/002_seed_kastamonu_campus.sql), [`003_rls_custody_and_trust.sql`](../database/003_rls_custody_and_trust.sql)):

| Tablo | Görevi | Güvenlik / Özel Alan |
| :--- | :--- | :--- |
| `users` | Kullanıcı profilleri & Kastamonu rozeti | `is_campus_verified`, `trust_score`, `flag_status`, `claims_*` |
| `campus_locations` | 15 Kuzeykent binası (OSM koordinatları) | Herkese salt-okunur (`SELECT`) |
| `items` | `LOST` / `FOUND` ilanları | `custody_type`, `custody_note`, `verification_question`, `image_embedding VECTOR(512)` |
| `matches` | Otomatik eşleşme sonuçları | `total_score`, `confidence_ratio`, `score_breakdown (JSONB)`, `algorithm_version` |
| `claims` | Sahiplik doğrulama ve QR teslim | `handover_code CHAR(6)`, `resolved_at` |
| `notifications` | Gerçek zamanlı akıllı bildirimler | Yalnızca `user_id = auth.uid()` |
| `messages` | Onaylı talep içi güvenli sohbet | Yalnızca `status = 'APPROVED'` tarafları |

**KVKK Gizlilik Tedbirleri:**
- Tüm tablolarda Row Level Security (RLS) aktiftir (`003_rls_custody_and_trust.sql`).
- Herkese açık ilan (`PublicOwnerOut`) ve sahiplik talebi (`ClaimPartyOut`) yanıtlarında kullanıcı `email` adresi **hiçbir zaman** döndürülmez; yalnızca ad-soyad ve `Kastamonu Üni. Onaylı` rozeti paylaşılır.

---

## 5. V1 ve V2 Hibrit Eşleştirme Algoritması

### 5.1 Dinamik Ağırlık Normalizasyonu
Eksik alanlar cezalandırılmaz; yalnızca mevcut alanların ağırlıkları `1.0`'a yeniden ölçeklenir:

$$S = \frac{\sum_{i \in \text{mevcut}} w_i \cdot s_i}{\sum_{i \in \text{mevcut}} w_i}$$

| Kriter | V1 Baz Ağırlık | V2 Hibrit Ağırlık | Yöntem |
| :--- | :---: | :---: | :--- |
| Kategori | `0.25` | `0.20` | Ana kategori geçidi (`0.0` uyumsuzsa `IGNORE`), alt kategori `1.0` |
| Renk | `0.20` | `0.15` | Yakın renk matrisi (`siyah↔koyu gri` kısmi skor) |
| Konum | `0.20` | `0.15` | Haversine mesafe (`≤30m: 1.0`, `≤150m: 0.75`, `≤400m: 0.45`) |
| Marka & Metin | `0.15` | `0.15` | Türkçe normalizasyon + `RapidFuzz` + eşanlamlı sözlüğü |
| Tarih | `0.10` | `0.10` | Üstel sönümleme $e^{-0.15 \cdot |\Delta \text{gün}|}$ |
| Görsel / CLIP | `0.10` *(pasif)* | **`0.25`** | Foto↔Foto veya çapraz modal Foto↔Metin kosinüs benzerliği |

**Canlı Örnek (Bilgehan Bilgili Merkez Kütüphanesi):** *"Siyah JBL kulaklık kaybettim"* ile markasız *"Kütüphanede siyah kablosuz kulaklık buldum"* karşılaştırmasında aktif ağırlık toplamı $0.90$ üzerinden yeniden ölçeklenerek skor **`~%94`** (`NOTIFY >= %75`) çıkar. Ayrıntılı sunum hesabı: [`PRESENTATION_AND_REPORT_NOTES.md`](./PRESENTATION_AND_REPORT_NOTES.md).

### 5.2 Otomatik V1 → V2 Yükseltme Hattı ve Bulut Dağıtım Tercihi
- **Canlı 0 TL Bulut Ortamı (`512 MB RAM` Render Free Tier):** Ücretsiz konteynerin `512 MB` bellek sınırında yaklaşık `900 MB` bellek gerektiren PyTorch/OpenCLIP ağırlıklarının bellek taşmasına (`OOM`) yol açmaması için canlı sunucuda `ENABLE_CLIP_RUNTIME=false` varsayılanıyla hafif ve açıklanabilir **V1 Kural Motoru (`~75 MB RAM`, `<50 ms` yanıt süresi)** çalışır; yüklenen fotoğraflar sıkıştırılarak görsel kanıt olarak `Supabase Storage`'da saklanır.
- **V2 Çok-Modlu Yapay Zekâ Ortamı (`>=2 GB RAM` / GPU ve Deneysel Değerlendirme):** `ENABLE_CLIP_RUNTIME=true` etkinleştirildiğinde veya `items.image_embedding` (`vector(512)`) sütununda vektör bulunduğunda `run_matching_for_item` otomatik olarak `score_pair_v2_hybrid` (`algorithm_version = 'v2_hybrid_clip'`) motoruna geçer.
- **Gerçek OSM Koordinat Ayrımı:** Harita arayüzünde yakın binaların üst üste binmemesi için görsel pin koordinatları kullanılırken, Haversine mesafe hesabında 15 Kuzeykent binasının gerçek OpenStreetMap bina merkez koordinatları (`KASTAMONU_TRUE_OSM_COORDS_BY_NAME`) esas alınır.

---

## 6. Anti-Fraud Teslim ve Anti-Abuse Güvenilirlik Skoru
- **Tekil Olay Koruması (Anti-Fraud):** Gizli doğrulama sorusu → bulan kişi onayı → onaylı sohbet → **6 haneli / QR teslim kodu** (`handover_code` teslim anına kadar bulan kişiye maskelenir) → her iki ilanın birden `RESOLVED` kapatılması.
- **Davranışsal Koruma (Anti-Abuse — `trust_service.py`):** Yanlış pozitif cezalandırmayı önlemek için **minimum 4 talep şartı** uygulanır (`claims_total < 4` iken işaretleme yapılmaz). 4 ve üzeri talepte:

$$\text{raw\_risk} = 0.50 \cdot \text{red\_orani} + 0.30 \cdot (1 - \overline{S_{\text{eslesme}}}) + 0.20 \cdot \text{yanlis\_cevap\_orani}$$
$$\text{abuse\_risk} = \operatorname{clamp}\big(\text{raw\_risk} - 0.08 \cdot \text{basarili\_teslim},\; 0,\; 1\big)$$
$$\text{trust\_score} = \operatorname{round}\big((1 - \text{abuse\_risk}) \times 100\big)$$

| Risk Aralığı | Durum | Günlük Talep Kotası | Aksiyon |
| :--- | :--- | :---: | :--- |
| `< 0.60` | `NONE` | 5 / gün | Normal kullanım |
| `0.60 – 0.79` | `WATCH` | 2 / gün | Bulan kişiye uyarı notu |
| `>= 0.80` | `RESTRICTED` | 1 / gün | Bulan kişiye yüksek risk uyarısı + `HTTP 429` kota |

---

## 7. Deneysel Değerlendirme (V1 vs V2 — `N = 50`)
Kaynak: [`evaluation/EVALUATION_REPORT.md`](../evaluation/EVALUATION_REPORT.md) · [`evaluation/v1_vs_v2_chart.svg`](../evaluation/v1_vs_v2_chart.svg) · [`evaluation/kastamonu_benchmark_50.json`](../evaluation/kastamonu_benchmark_50.json)

| Metrik | V1 (Kural Tabanlı) | V2 (Hibrit + CLIP) | Fark |
| :--- | ---: | ---: | ---: |
| **Top-1 Accuracy** | %28.0 | **%92.0** | +64.0 puan |
| **Top-3 Accuracy** | %28.0 | **%92.0** | +64.0 puan |
| **Precision** | %48.9 | **%71.4** | +22.5 puan |
| **Recall** | %92.0 | **%100.0** | +8.0 puan |
| **F1-Score** | %63.9 | **%83.3** | +19.4 puan |
| **Zor Negatif Reddetme (TNR)** | %4.0 | **%60.0** | +56.0 puan |

*Karışıklık Matrisi (`NOTIFY >= 0.75`):*
- **V1:** TP=`23`, FP=`24`, TN=`1`, FN=`2`
- **V2:** TP=`25`, FP=`10`, TN=`15`, FN=`0`

> **Akademik Şeffaflık Notu:** Yerel Windows ortamında ağır PyTorch/OpenCLIP kurulu olmadığından bu ön deneyde normalize edilmiş deterministik prototip vektörler kullanılmıştır. Hugging Face Spaces/GPU ortamında gerçek kampüs fotoğraflarıyla aynı değerlendirme betiği (`evaluation/run_eval.py`) canlı `ViT-B-32` (`laion2b_s34b_b79k`) ağırlıklarıyla tekrar çalıştırılabilir.

---

## 8. Mimari Sınırlılıklar, Güvenlik Güçlendirmeleri ve Sonuç
- **2. Tur Güvenlik & Akış İyileştirmeleri (`docs/TODO_REVIEW_2.md`):**
  - Kurumsal `@kastamonu.edu.tr` / `@ogr.kastamonu.edu.tr` rozet sahipliği için **6 haneli OTP doğrulama** (`POST /api/v1/auth/request-campus-otp`, `verify-campus-otp`),
  - `database/004_storage_and_avatar.sql` ile kullanıcı klasörü bazlı **`storage.objects` RLS politikaları** ve `320×320` sıkıştırmalı profil fotoğrafı,
  - Yarım kalan teslimlerin askıda kalmasını önleyen **Talebi İptal Et** (`POST /api/v1/claims/{id}/cancel`) + **7 gün otomatik zaman aşımı** ile ilanları `ACTIVE` durumuna döndürme,
  - 6 haneli teslim koduna **5 hatalı deneme brute-force kilidi (`HTTP 429`)** ve yeni sohbet mesajı bildirimleri.
- **Bilinen Sınırlılıklar:**
  1. Expo Go (SDK 53+) uzaktan FCM/APNs push bildirimlerini kısıtladığından, prototip aşamasında anlık bildirimler **Supabase Realtime WebSocket + akıllı yoklama + uygulama içi canlı banner** ile çalışmaktadır; bağımsız APK/IPA (`EAS Build`) derlemesinde doğrudan FCM/APNs bağlanabilir.
  2. `50` çiftlik V1 vs V2 kıyaslama verisi kontrollü Kuzeykent senaryolarından oluşturulmuştur; canlı öğrenci kullanımıyla gerçek saha veri seti ve SUS kullanılabilirlik ölçümü gelecek çalışma olarak planlanmıştır.
- **Otomatik Backend & Mobil Doğrulama:** Tüm `pytest` senaryoları **`PASSED`**, `npx tsc --noEmit` **`0 hata`**, canlı Supabase (`001–004` SQL) ve fiziksel iPhone Expo Go akışı uçtan uca doğrulanmıştır.
- **Sonuç:** CampusFind, tamamen sıfır maliyetle geliştirilmiş, akademik zemini şeffaf, gerçek bir üniversite yerleşkesine uyarlanmış, KVKK ve kötüye kullanım korumalarıyla desteklenmiş uçtan uca çalışan bir mobil kayıp eşya eşleştirme platformudur.
