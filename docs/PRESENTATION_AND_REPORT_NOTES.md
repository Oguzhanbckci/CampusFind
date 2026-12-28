# CampusFind — Sunum ve Proje Raporu Notları

Bu belge, jüri sunumu ve bitirme/proje raporu için **canlı matematik slaytını (B3)**, **Anti-Abuse (Güvenilirlik Skoru) bölümünü (C5)** ve **V1 vs V2 akademik deney özetini (A5)** içerir.

---

## 1. Sunum Slaytı: "Canlı Matematik" — Dinamik Ağırlık Normalizasyonu (B3)

**Senaryo (Kastamonu Üniversitesi — Bilgehan Bilgili Merkez Kütüphanesi):**
- **Kayıp İlanı (Ali):** *"Siyah JBL kulaklık kaybettim"* · Kategori: `elektronik/kulaklik` · Renk: `siyah` · Marka: `JBL` · Konum: `Bilgehan Bilgili Merkez Kütüphanesi (41.43591, 33.76432)` · Tarih: `2026-12-27`
- **Bulundu İlanı (Zeynep):** *"Kütüphanede siyah kablosuz kulaklık buldum"* · Kategori: `elektronik/kulaklik` · Renk: `siyah` · Marka: *(girilmemiş)* · Konum: `Bilgehan Bilgili Merkez Kütüphanesi (41.43591, 33.76432)` · Tarih: `2026-12-28`

### Adım Adım Skorlama (V1 Motoru)
V1 baz ağırlıkları: `category = 0.25`, `color = 0.20`, `location = 0.20`, `brand_text = 0.15`, `date = 0.10`, `photo = 0.10`.

1. **Kategori geçidi:** `elektronik/kulaklik == elektronik/kulaklik` → **`1.00`** (geçti)
2. **Aktif ağırlık toplamı:** `photo` V1'de devre dışı (`0.10` çıkarılır):
   $$W_{\text{aktif}} = 0.25 + 0.20 + 0.20 + 0.15 + 0.10 = 0.90$$
3. **Dinamik normalizasyon ($w_i' = w_i / 0.90$):**
   - `category`: $0.25 / 0.90 = 0.2778$ × `1.00` = **`0.2778`**
   - `color`: $0.20 / 0.90 = 0.2222$ × `1.00` = **`0.2222`** (Aynı renk: Siyah)
   - `location`: $0.20 / 0.90 = 0.2222$ × `1.00` = **`0.2222`** (Haversine `~0 m`)
   - `brand_text`: $0.15 / 0.90 = 0.1667$ × *(ör. RapidFuzz metin `%72`, marka eksik olduğu için cezalandırılmaz)* ≈ **`0.1200`**
   - `date`: $0.10 / 0.90 = 0.1111$ × $e^{-0.15 \times 1} \approx 0.8607$ = **`0.0956`**
4. **Toplam Skor:**
   $$S = 0.2778 + 0.2222 + 0.2222 + 0.1200 + 0.0956 = \mathbf{0.9378} \approx \mathbf{\%94}$$
5. **Güven Oranı (`confidence_ratio`):** `0.90 - 0.05 (marka eksik) = 0.85` (**%85**)
6. **Karar:** `0.94 >= 0.75` → **`NOTIFY`** → Her iki kullanıcıya **anlık akıllı bildirim** düşer.

> **Sunum Geçiş Cümlesi:** *"Gördüğünüz gibi Zeynep marka girmemiş olsa bile sistem bunu cezalandırmak yerine mevcut alanları %100'e yeniden ölçekliyor ve kararını şeffaf biçimde açıklıyor. Şimdi aynı örneği iPhone'da canlı gösterelim."*

---

## 2. Rapor Bölümü: Kötü Niyetli Talepçi Tespiti (Anti-Abuse — C5)

### Problem Tanımı
Kayıp eşya sistemlerinde fırsatçı veya kötü niyetli kullanıcılar, gerçek sahibi olmadıkları eşyalara ardışık sahiplik talebi açabilir. Gizli doğrulama sorusu ve QR/kod teslimi tekil olayı korurken, **tekrarlayan kötü niyetli davranışı** tespit etmek için kullanıcı bazlı bir **Güvenilirlik Skoru (`trust_service.py`)** geliştirilmiştir.

### Matematiksel Model
**Minimum Örnek Şartı:** Yanlış pozitif cezalandırmayı önlemek için `claims_total < 4` iken kullanıcı **hiçbir zaman** işaretlenmez (`flag_status = NONE`).

En az 4 talep sonrasında (`claims_total >= 4`):
$$\text{raw\_risk} = 0.50 \cdot \text{red\_orani} + 0.30 \cdot (1 - \overline{S_{\text{eslesme}}}) + 0.20 \cdot \text{yanlis\_cevap\_orani}$$
$$\text{abuse\_risk} = \operatorname{clamp}\big(\text{raw\_risk} - 0.08 \cdot \text{basarili\_teslim},\; 0,\; 1\big)$$
$$\text{trust\_score} = \operatorname{round}\big((1 - \text{abuse\_risk}) \times 100\big)$$

### Kademeli Yaptırım Politikası
| Risk Aralığı | Durum (`flag_status`) | Günlük Talep Limiti | Görünürlük ve Aksiyon |
| :--- | :--- | :---: | :--- |
| `< 0.60` | `NONE` | 5 / gün | Normal kullanım |
| `0.60 – 0.79` | `WATCH` | 2 / gün | Bulan kişiye *"Doğrulama cevabını dikkatle kontrol edin"* uyarısı |
| `>= 0.80` | `RESTRICTED` | 1 / gün | Bulan kişiye yüksek risk uyarısı + `HTTP 429` günlük kota |

- **KVKK ve Adalet:** Kullanıcının kendi profilinde puanı ve gerekçesi şeffafça gösterilir (`GET /api/v1/auth/trust`). Hiçbir otomatik kalıcı ban uygulanmaz; başarılı QR teslimleri skoru otomatik olarak toparlar.

---

## 3. V1 vs V2 (Hibrit CLIP) Akademik Değerlendirme Özeti (A5)

Tam rapor ve grafik: [`evaluation/EVALUATION_REPORT.md`](../evaluation/EVALUATION_REPORT.md) · [`evaluation/v1_vs_v2_chart.svg`](../evaluation/v1_vs_v2_chart.svg)

Kastamonu Üniversitesi Kuzeykent Yerleşkesi için hazırlanan `N = 50` (25 gerçek eşleşme, 25 zor negatif) benchmark sonuçları (`NOTIFY >= 0.75`):

| Metrik | V1 (Kural Tabanlı) | V2 (Hibrit + CLIP) | Değişim |
| :--- | ---: | ---: | ---: |
| **Top-1 Accuracy** | %28.0 | **%96.0** | +68.0 puan |
| **Top-3 Accuracy** | %28.0 | **%96.0** | +68.0 puan |
| **Precision** | %47.8 | **%71.4** | +23.6 puan |
| **Recall** | %88.0 | **%100.0** | +12.0 puan |
| **F1-Score** | %62.0 | **%83.3** | +21.3 puan |
| **Zor Negatif Reddetme** | %4.0 | **%60.0** | +56.0 puan |

> **Önemli Metodoloji Notu:** Yerel Windows ortamında ağır `torch`/`open_clip_torch` bağımlılıklarını zorunlu kılmamak adına ön deneyde normalize edilmiş deterministik prototip embedding vektörleri kullanılmıştır. Gerçek kampüs fotoğraflarıyla Hugging Face Spaces/GPU ortamında `backend/requirements-v2-ai.txt` üzerinden canlı `ViT-B-32` (`laion2b_s34b_b79k`) çıkarımıyla aynı betik tekrar çalıştırılabilir.
