# SUS Kullanılabilirlik Testi ve Sunum Günü Yedek Planı (Runbook)

Bu doküman [`TODO_REVIEW_2.md`](./TODO_REVIEW_2.md) kapsamındaki **Madde 21 (Gerçek Öğrenci Değerlendirmesi & SUS Anketi)** ve **Madde 24 (Sunum Günü Demo Yedek Planı)** için hazırlanmış uygulamalı kılavuzdur.

---

## Bölüm 1 — Gerçek Öğrenci Veri Toplama ve SUS Kullanılabilirlik Anketi (Madde 21)

### 1.1 20 İlanlık Gerçek Kampüs Saha Testi Protokolü
Sunum öncesinde **5–10 gönüllü öğrenciden** aşağıdaki senaryoyu tamamlamaları istenir:
1. Uygulamaya kayıt olup KVKK aydınlatma metnini onaylamak ve isteğe bağlı profil fotoğrafı eklemek.
2. Gerçekten kaybettikleri/buldukları veya yanlarındaki bir eşyadan (kulaklık, termos, şarj aleti, çanta vb.) **toplam 20 gerçek ilan** (10 kayıp + 10 bulundu) açmak.
3. Kuzeykent haritasından bina seçip en az 1 eşleşmede `%` kırılım kartını incelemek.
4. En az 1 doğrulama talebi → mesajlaşma → **6 haneli / QR teslim** akışını tamamlamak.

### 1.2 Türkçe Sistem Kullanılabilirlik Ölçeği (SUS — 10 Madde)
Her katılımcı maddeleri **`1` (Kesinlikle Katılmıyorum) – `5` (Kesinlikle Katılıyorum)** arasında puanlar:

| # | İfade | 1 | 2 | 3 | 4 | 5 |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| 1 | CampusFind uygulamasını kampüste düzenli olarak kullanmak isterim. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 2 | Uygulamayı gereksiz derecede karmaşık buldum. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 3 | Uygulamanın kullanımının kolay olduğunu düşündüm. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 4 | Uygulamayı kullanabilmek için teknik desteğe ihtiyacım olacağını düşünüyorum. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 5 | Uygulamadaki farklı işlevlerin (Harita, İlan Ver, Mesajlar, QR Teslim) iyi bütünleştiğini gördüm. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 6 | Uygulamada çok fazla tutarsızlık olduğunu düşündüm. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 7 | Çoğu öğrencinin bu uygulamayı çok hızlı öğreneceğini hayal ediyorum. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 8 | Uygulamayı kullanırken kendimi çok hantallaşmış/zorlanmış hissettim. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 9 | Uygulamayı kullanırken kendimden çok emin hissettim. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 10 | Bu uygulamayı verimli kullanabilmek için önceden çok şey öğrenmem gerekti. | ☐ | ☐ | ☐ | ☐ | ☐ |

### 1.3 SUS Skoru Hesaplama Formülü
- **Tek numaralı maddeler (`1, 3, 5, 7, 9`):** `Puan − 1`
- **Çift numaralı maddeler (`2, 4, 6, 8, 10`):** `5 − Puan`
- **Toplam SUS Skoru:** `(10 maddenin dönüştürülmüş toplamı) × 2.5` → **`0 – 100`** aralığında sonuç verir.
- **Yorumlama Referansı:** `>= 68` kabul edilebilir, `>= 80` mükemmel kullanılabilirlik.

---

## Bölüm 2 — Sunum Günü 3 Katmanlı Demo Yedek Planı (Madde 24)

### Katman 1 — Birincil Canlı Demo (Bulut + iPhone Expo Go)
Sunuma **2–3 dakika kala**:
1. Tarayıcıda `https://campusfind-4e31.onrender.com/health` adresini aç ve `{"status": "ok"}` yanıtını gör (Render ücretsiz planın soğuk başlatma beklemesini ortadan kaldırır).
2. `https://campusfind-4e31.onrender.com/docs` adresinin açık olduğunu doğrula.
3. Gerekirse sunum öncesi temiz demo verisini yenile:
   ```powershell
   cd C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend
   .\.venv\Scripts\python.exe scripts\seed_kastamonu_demo.py --clean
   .\.venv\Scripts\python.exe scripts\seed_kastamonu_demo.py
   ```
4. İkinci cihazda (veya bilgisayarda Expo Web) ikinci bir demo hesabı hazır tut.

### Katman 2 — Yerel Ağ Yedek Planı (İnternet / Render Yavaşlarsa)
1. Telefonun kişisel erişim noktasını (hotspot) açıp dizüstü bilgisayarı bağla.
2. Bilgisayarın yerel IP'sini öğren (`ipconfig`) ve yerel FastAPI sunucusunu başlat:
   ```powershell
   cd C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
3. `mobile/.env` içindeki `EXPO_PUBLIC_API_URL` değerini geçici olarak `http://<BILGISAYAR_IP>:8000` yapıp Expo terminalinde `r` ile yenile.

### Katman 3 — Çevrimdışı 90 Saniyelik Yedek Video Kontrol Listesi
Sunumdan bir gün önce telefon ekran kaydıyla aşağıdakileri içeren **90 saniyelik MP4** yedek video hazırla:
- [ ] Animasyonlu Kastamonu Üniversitesi açılış ekranı ve **Keşfet** vitrini (`00:00–00:15`)
- [ ] Birleşik **Kuzeykent Yerleşke Haritası** ve bina seçimi (`00:15–00:30`)
- [ ] Fotoğraflı **Kayıp / Bulundu** ilanı açma ve otomatik eşleşme `%` kırılımı (`00:30–00:55`)
- [ ] **Mesaj Kutusu** (`Ali — Ürün`), doğrulama onayı ve **6 haneli / QR teslim** (`00:55–01:20`)
- [ ] `evaluation/v1_vs_v2_chart.svg` V1 vs V2 deney sonucu ve **Hesabım** güven puanı (`01:20–01:30`)
