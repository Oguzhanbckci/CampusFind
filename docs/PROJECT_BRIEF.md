# PROJECT_BRIEF.md — Proje İçeriği, Fikir ve Akademik Sunum Rehberi

**Proje Adı:** Kampüs Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi  
**Tür:** Tek kişilik, 1 dönemlik (~10 hafta) üniversite proje dersi / bitirme projesi  
**Platform:** Mobil (iOS + Android — React Native + Expo) · **Bütçe:** 0 TL

---

## 1. Problem Tanımı
Üniversite kampüslerinde her gün kulaklık, cüzdan, öğrenci kartı, termos, anahtarlık ve şarj aleti gibi eşyalar kayboluyor. Mevcut çözümler (WhatsApp grupları, danışma defterleri veya basit ilan panoları) **ilanları yalnızca listeler; birbirleriyle ilişkilendirmez**:
- Öğrenci A: *"Siyah JBL kulaklık kaybettim."*
- Öğrenci B: *"Kütüphanede siyah kablosuz kulaklık buldum."*
- İki ilan aynı anda sistemde olsa bile **sistem bunların aynı eşya olduğunu bilmez** ve iki taraf da birbirini bulamaz.

---

## 2. Çözüm ve Özgünleştirme
Sadece *"Kayıp eşya uygulaması"* yerine:  
**“Kampüs Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi”**

Kullanıcı ilan girerken yapılandırılmış alanları paylaşır:
- Eşya kategorisi (ana + alt kategori)
- Renk
- Marka (opsiyonel)
- Fotoğraf (opsiyonel — gerçek hayatta kaybeden kişide çoğu zaman fotoğraf yoktur!)
- Bulunduğu / kaybedildiği kampüs binası
- Tarih
- *(Yalnızca bulundu ilanında)* Gizli doğrulama sorusu (anti-fraud)

Sistem yeni ilanı karşı tipteki aktif ilanlarla **çift yönlü** karşılaştırır, eksik alanları dinamik ağırlık normalizasyonuyla telafi eder, **açıklanabilir `%` skor kırılımı** üretir ve eşik (`>= %75`) aşıldığında karşı tarafa **anlık akıllı bildirim** düşürür.

---

## 3. Akademik Arka Plan ve Özgün Katkılarımız
- **İlgili çalışmalar:**
  - *UTHM LostHub (2026):* Üniversite kampüsü için Firebase/Android tabanlı kayıp-eşya yönetim sistemi.
  - *CNN Destekli Kayıp Eşya Eşleştirme (2026):* Görüntü tanıma ile eşya eşleştiren akademik yaklaşım.
- **Bu projenin özgün mühendislik katkıları:**
  1. **Eksik alanlara dayanıklı dinamik ağırlık normalizasyonu:** Bulan kişi markayı bilmiyorsa veya kaybeden kişinin fotoğrafı yoksa gerçek eşleşme haksız yere cezalandırılmaz; güven oranı (`confidence_ratio`) şeffafça gösterilir.
  2. **Ana kategori geçidi + yakın renk matrisi + Haversine kampüs mesafesi:** Aynı renk ve aynı binadaki farklı eşyalar (*siyah cüzdan ↔ siyah kulaklık*) engellenir; komşu binalar ve yakın renkler (*siyah ↔ koyu gri*) kısmi puan alır.
  3. **Açıklanabilir eşleşme kartı (Explainable Match):** Sadece `%87` yerine neden `%87` olduğunu kriter bazlı kanıtlarla gösterir.
  4. **CLIP ile Foto↔Metin eşleştirme (V2):** Kaybeden kişide fotoğraf olmasa bile bulunan fotoğraf ile kayıp açıklaması karşılaştırılabilir.
  5. **Anti-Fraud teslim akışı:** Gizli doğrulama sorusu → onaylı sohbet → 6 haneli / QR kodla teslim kapama.
  6. **Deneysel değerlendirme (V1 vs V2):** 40–60 kampüs ilanı senaryosunda Top-1, Top-3, Precision/Recall/F1 karşılaştırması.

---

## 4. Hedef Kullanıcılar ve Kullanım Senaryoları
| Rol | Ne Yapar? |
| :--- | :--- |
| **Kayıp Eşya Bildiren (Öğrenci)** | Hızlıca kayıp ilanı açar, olası eşleşmeleri kırılımlı görür, bildirim alır, gizli soruyu yanıtlayarak eşyasını talep eder ve teslim kodunu/QR'ı gösterir. |
| **Bulan Kişi (Öğrenci / Görevli)** | Eşyayı fotoğraflayıp gizli doğrulama sorusuyla ilan açar, eşleşen talebi inceler, onaylayıp güvenli sohbette buluşma yeri ayarlar ve teslim kodunu girerek ilanı kapatır. |
| **Yönetici / Jüri İstatistik Görünümü** | Kampüste en çok kayıp yaşanan binaları (yoğunluk özeti) ve eşleştirme başarı oranını inceler. |

---

## 5. Jüri / Hoca Sunumu: Beklenen 6 Soru ve Hazır Cevaplar

1. **“Başkası ilanı görüp ‘bu benim’ derse ne olacak?”**  
   Bulan kişi ilanı açarken dışarıdan bilinmeyen bir **gizli doğrulama sorusu** girer (ör. *"Kılıfın arkasındaki sticker nedir?"*). Eşleşme doğrulansa bile doğrudan telefon paylaşılmaz; sohbet yalnızca bulan kişi cevabı onaylayınca açılır ve teslim **6 haneli / QR kodla** kapatılır.
2. **“Kaybeden kişinin elinde eşyasının fotoğrafı yoksa görsel eşleştirme nasıl çalışacak?”**  
   V1'de dinamik ağırlık normalizasyonu eksik fotoğrafı cezalandırmaz. V2'de sadece `MobileNet` (Foto↔Foto) yerine **CLIP (`ViT-B-32`)** kullandığımız için iki foto varsa Foto↔Foto, yalnızca bulanın fotosu varsa **Foto↔Metin** kosinüs benzerliği hesaplanır.
3. **“Siyah cüzdan ile siyah kulaklık aynı gün kütüphanede bulundu diye eşleşmez mi?”**  
   Hayır. Skorlamadan önce **Ana Kategori Geçidi** uygulanır; `main_category` uyumsuzsa skor doğrudan `0.0` ve karar `IGNORE` döner (birim testle doğrulanmıştır).
4. **“Neden Firebase değil Supabase PostgreSQL seçtin?”**  
   Çoklu kriterli eşleştirme sorguları ve rapordaki ilişkisel ER diyagramı SQL'de çok daha temizdir; ayrıca Supabase içinde **`pgvector`** hazır gelir, böylece V2 CLIP 512-boyutlu embedding'leri aynı veritabanında saklanıp sorgulanabilir.
5. **“Bilgisayarın Windows ama iPhone kullanıyorsun; iOS uygulamasını nasıl geliştirdin?”**  
   Mac veya ücretli Apple Developer hesabı (`\$99`) gerektiren native Xcode yerine **React Native + Expo Go** kullandım. Tek kod tabanıyla hem gerçek iPhone'da hem Windows'taki Android Emülatör'de canlı çalışır.
6. **“Projenin akademik ölçüm çıktısı nedir?”**  
   `evaluation/` veri setinde 40–60 Türkçe kampüs senaryosu üzerinde **V1 (kural tabanlı)** ve **V2 (hibrit + CLIP)** Top-1, Top-3, Precision, Recall ve F1 metrikleri karşılaştırılarak raporlanır.

---

## 6. Canlı Sunum Senaryosu (Çift Cihaz Demo Planı)
1. **iPhone (Expo Go):** *"Siyah JBL kulaklık kaybettim"* (`Merkez Kütüphane`, `siyah`, `JBL`).
2. **Android Emülatör (Excalibur):** *"Kütüphanede siyah kablosuz kulaklık buldum"* (marka boş bırakılır → dinamik normalizasyon şovu).
3. Saniyeler içinde iPhone ekranına **`%90+ Eşleşme!`** bildirimi ve açıklanabilir kırılım kartı düşer.
4. Talep → gizli soru yanıtı → onay → sohbet → **QR / 6 haneli teslim kodu** okutulup iki ilan birden `RESOLVED` olarak kapanır.
