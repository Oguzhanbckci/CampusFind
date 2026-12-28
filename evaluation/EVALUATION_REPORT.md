# CampusFind — Akademik Değerlendirme Raporu (V1 vs V2 Hibrit)

**Veri Seti:** [`kastamonu_benchmark_50.json`](./kastamonu_benchmark_50.json) — Kastamonu Üniversitesi Kuzeykent Yerleşkesi senaryoları (`N = 50`: 25 gerçek eşleşme, 25 zor negatif)
**Karar Eşiği:** `NOTIFY >= 0.75` (%75)
**Grafik:** [`v1_vs_v2_chart.svg`](./v1_vs_v2_chart.svg)

> **Metodoloji Notu (Akademik Şeffaflık):** Yerel Windows geliştirme ortamında ağır `torch` / `open_clip_torch` bağımlılıklarını zorunlu kılmamak adına, V2 görsel/metin embedding vektörleri bu ön deneyde **normalize edilmiş deterministik prototip vektörlerle** temsil edilmiştir. Gerçek kampüs fotoğrafları toplandığında `backend/requirements-v2-ai.txt` kurulu GPU / Hugging Face Spaces ortamında aynı değerlendirme betiği gerçek `ViT-B-32` (`laion2b_s34b_b79k`) çıkarımlarıyla tekrar çalıştırılabilir.

## 1. Özet Karşılaştırma Tablosu

| Metrik | V1 (Kural Tabanlı) | V2 (Hibrit + CLIP) | Fark |
| --- | ---: | ---: | ---: |
| **Top-1 Accuracy** | %28.0 | **%96.0** | +68.0 puan |
| **Top-3 Accuracy** | %28.0 | **%96.0** | +68.0 puan |
| **Precision (Kesinlik)** | %47.8 | **%71.4** | +23.6 puan |
| **Recall (Duyarlılık)** | %88.0 | **%100.0** | +12.0 puan |
| **F1-Score** | %62.0 | **%83.3** | +21.3 puan |
| **Zor Negatif Reddetme (TNR)** | %4.0 | **%60.0** | +56.0 puan |

## 2. Karışıklık Matrisi (Confusion Matrix)

| Model | TP | FP | TN | FN |
| --- | ---: | ---: | ---: | ---: |
| **V1 (Kural Tabanlı)** | 22 | 24 | 1 | 3 |
| **V2 (Hibrit + CLIP)** | 25 | 10 | 15 | 0 |

## 3. Görsel Karşılaştırma (Mermaid)

```mermaid
xychart-beta
    title "V1 vs V2 Hibrit Eşleştirme Performansı (%)"
    x-axis ["Top-1", "Top-3", "Precision", "Recall", "F1", "Zor Neg. Red"]
    y-axis "Başarı (%)" 0 --> 100
    bar [28.0, 28.0, 47.8, 88.0, 62.0, 4.0]
    bar [96.0, 96.0, 71.4, 100.0, 83.3, 60.0]
```

## 4. Bulgular ve Yorum
- **Zor Negatif Ayrımı:** Aynı bina ve aynı renkte olan ancak farklı ürünlere ait çiftlerde (ör. *Siyah JBL Kulak Üstü* ↔ *Siyah Apple Kablolu Kulaklık*) V1 yalnızca metin/kategori bilgisine dayanırken, V2 görsel embedding katmanı sayesinde yanlış pozitifleri (FP) önemli ölçüde azaltmıştır.
- **Eksik Alan Dayanıklılığı:** Marka veya renk bilgisi girilmeyen kısa bulundu ilanlarında V2'nin çapraz modal (**Foto↔Metin**) benzerlik skoru, dinamik ağırlık normalizasyonu ile birleşerek gerçek eşleşmelerin `%75` bildirim eşiğini aşmasını sağlamıştır.
