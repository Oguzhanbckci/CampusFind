# Akademik Değerlendirme ve Deney Planı (Faz 4 — Hafta 9)

Bu klasör, proje raporunda ve sunumda sunulacak **V1 (Kural Tabanlı)** ile **V2 (Hibrit + CLIP Görsel Benzerlik)** eşleştirme performansını ölçmek için hazırlanmıştır.

## Değerlendirme Metrikleri
- **Top-1 Accuracy:** Gerçek eşleşen ilanın sıralamada 1. sırada çıkma oranı.
- **Top-3 Accuracy:** Gerçek eşleşen ilanın ilk 3 öneri içinde yer alma oranı.
- **Precision / Recall / F1:** `NOTIFY` eşiği (`>= 0.75`) için doğru bildirim / kaçırılan eşleşme dengesi.
- **False Positive Rate (Zor Negatifler):** Aynı renk + aynı bina ama farklı eşya çiftlerinin (`siyah cüzdan` ↔ `siyah kulaklık`) engellenme oranı.

## Dosyalar
- [`sample_pairs.json`](./sample_pairs.json): 5 başlangıç senaryosu (Hafta 9'da 40–60 gerçekçi kampüs ilanına genişletilecek).
