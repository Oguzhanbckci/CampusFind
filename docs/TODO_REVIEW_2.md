# TODO_REVIEW_2.md — 2. Tur Akademik İnceleme (Hoca Gözüyle Eksikler & İyileştirme Planı)

**Oluşturulma:** 2026-12-31
**Amaç:** Jüri savunması ve ürünleşme kalitesi açısından tespit edilen 24 maddenin öncelik sırasıyla takip edilmesi ve adım adım kapatılması.

Öncelik Seviyeleri:
- 🔴 **Kritik (Hemen):** Jüri savunmasında doğrudan sorulacak güvenlik, doğruluk ve veri bütünlüğü maddeleri
- 🟠 **Önemli (Sunumdan Önce):** Mühendislik kalitesini, akış tutarlılığını ve görsel bütünlüğü yükselten maddeler
- 🟡 **Artı Puan (Ürünleşme):** Moderasyon, KVKK detayları ve kullanıcı deneyimi genişletmeleri
- 🔵 **Kod Kalitesi & Süreç:** Dokümantasyon senkronu, test kapsamı ve sunum hazırlığı

---

## 0. Kullanıcı Tarafından Bildirilen Akış Düzeltmeleri

- [x] 🔴 **U1. İlan Ver (`create.tsx`) kayıt sonrası yönlendirme ve form sıfırlama düzeltmesi**
  - İlan yayınlandığında doğrudan formun üstüne karmaşık yığın (`stack`) açmak yerine net **"İlanın Başarıyla Yayınlandı!"** onay ekranı gösterilir.
  - Tüm form alanları (başlık, açıklama, marka, fotoğraf, doğrulama sorusu, emanet bilgisi, renk) otomatik sıfırlanır; sekmeye tekrar dönüldüğünde form boş karşılar.
  - "İlanımı ve Eşleşmeleri Gör" seçildiğinde alt sekme önce `Keşfet`'e alınır; böylece geri dönüldüğünde tekrar bilgi doldurma ekranına düşülmez.

---

## 1. 🔴 Kritik Maddeler (Hemen Yapılacaklar)

- [x] 🔴 **1. Kurumsal "Kastamonu Üniversitesi" rozeti için 6 haneli OTP doğrulama mekanizması**
  - `POST /api/v1/auth/request-campus-otp` ve `POST /api/v1/auth/verify-campus-otp` uç noktaları.
  - `REQUIRE_CAMPUS_OTP` yapılandırma desteği (demo akışını bozmadan kurumsal e-posta sahipliğini 6 haneli kodla doğrulama ve `Hesabım` üzerinden doğrulama arayüzü).
- [x] 🔴 **2. Canlı sistem (V1) ile deneysel yapay zekâ (V2 OpenCLIP) ayrımının dürüst raporlanması**
  - `README.md`, `docs/FINAL_PROJECT_REPORT.md` ve `docs/PRESENTATION_AND_REPORT_NOTES.md` içinde 512 MB ücretsiz bulutta `V1` kural motorunun (`ENABLE_CLIP_RUNTIME=false`), yüksek bellek/GPU ve 50 çiftlik deney ortamında `V2 OpenCLIP (ViT-B-32)` hibrit motorunun çalıştığının açıkça belgelenmesi.
- [x] 🔴 **3. Eşleştirme algoritmasında gerçek OSM koordinatlarının kullanılması**
  - Harita görselleştirmesindeki okunaklı pin koordinatları korunurken, Haversine (%20 konum ağırlığı) hesaplamasında 15 Kuzeykent binasının gerçek OpenStreetMap bina merkez koordinatlarının (`KASTAMONU_TRUE_OSM_COORDS`) kullanılması.
- [x] 🔴 **4. Veritabanında `avatar_url` sütunu için resmi SQL migration (`database/004_storage_and_avatar.sql`)**
  - `public.users.avatar_url` sütununun eklenmesi ve karşı tarafın Mesaj Kutusu'nda profil fotoğrafını görebilmesi.
- [x] 🔴 **5. Supabase Storage (`storage.objects`) RLS erişim kuralları (`database/004_storage_and_avatar.sql`)**
  - Kullanıcıların yalnızca kendi klasörlerine (`{uid}/...` ve `avatars/{uid}.jpg`) yazabilmesini/silebilmesini sağlayan `storage.objects` politikaları.
- [x] 🔴 **6. Askıda kalan teslimlerin kurtarılması ("Talebi İptal Et" + 7 gün otomatik zaman aşımı)**
  - `POST /api/v1/claims/{claim_id}/cancel` uç noktası ve sohbet ekranında **"Talebi İptal Et"** butonu.
  - İptal edilen veya 7 günü aşan tamamlanmamış taleplerde ilanların otomatik olarak `ACTIVE` durumuna dönüp `Keşfet` akışına geri kazandırılması.

---

## 2. 🟠 Önemli Maddeler (Sunum Öncesi Mühendislik Kalitesi)

- [x] 🟠 **7. Sorgu performansı iyileştirmesi (N+1 azaltımı ve veritabanı filtrelemesi)**
  - `list_claims_for_user` toplu `.in_()` sorgularıyla (eşleşmeler, ilanlar, kullanıcılar, güven skoru önbelleği ve mesajlar) yeniden yazıldı.
- [x] 🟠 **8. Keşfet akışında sayfalama (`offset` / `Daha Fazla Yükle`) desteği**
  - `GET /api/v1/items?limit=20&offset=N` + `select_items_safe` `.range()` desteği + `index.tsx` altında **Daha Fazla İlan Yükle** butonu.
- [x] 🟠 **9. Yeni sohbet mesajı geldiğinde alıcıya otomatik bildirim üretilmesi**
  - `send_message` içinde karşı tarafa `"Yeni Mesaj"` bildirimi düşürülmesi.
- [x] 🟠 **10. Push bildirimi vs Realtime/Polling mimari sınırının raporda açıkça belirtilmesi**
  - Expo Go SDK 53+ kısıtı nedeniyle canlı bildirimlerin `Supabase Realtime + Akıllı Yoklama` ile çalıştığının, production APK/IPA derlemesinde FCM/APNs kullanılabileceğinin rapora işlenmesi.
- [x] 🟠 **11. `Hesabım -> İlanlarım` listesinin mantıksal ayrımı ve hayalet talep kayıtlarının gizlenmesi**
  - Doğrudan talep açıldığında arka planda üretilen `"Sahiplik Talebi: ..."` yardımcı kayıtlarının kullanıcı ilan listelerinden gizlenmesi.
  - `my-items.tsx` içinde **Aktif Kayıp**, **Sahibini Aradıklarım** ve **Teslim Arşivi** ayrımının netleştirilmesi.
- [x] 🟠 **12. 6 haneli teslim kodunda deneme sınırı (Brute-Force koruması)**
  - 5 hatalı teslim kodu denemesinden sonra doğrulama kilidi (`HTTP 429`).
- [x] 🟠 **13. Sessiz hata yutma (`except Exception: pass`) bloklarına yapılandırılmış `logging` eklenmesi**
  - `auth.py`, `items.py`, `matching_service.py`, `claim_service.py` ve `reports.py` modüllerine `logging.getLogger("campusfind.*")` eklendi.
- [x] 🟠 **18. Tüm ekranlarda tasarım bütünlüğü (`ui-theme.ts` standardizasyonu)**
  - `create.tsx`, `items/[id].tsx` ve `MatchCard.tsx` bileşenlerinin modern `getAppPalette` ve `getCardShadow` tasarım sistemine geçirilmesi.

---

## 3. 🟡 Artı Puan Maddeler (Sonraki Faz / Ürünleşme)

- [x] 🟡 **14. Uygunsuz ilan/mesaj şikâyet etme (`reports`) ve kampüs güvenlik moderasyon uç noktası**
  - `database/005_reports_and_lifecycle.sql`, `backend/app/routers/reports.py` (`POST /api/v1/reports`, `GET /api/v1/reports`, `PATCH /api/v1/reports/{id}/moderate`) ve mobil `ReportModal.tsx` (`items/[id].tsx` + `claims/[id].tsx`).
- [x] 🟡 **15. 30 günü aşan aktif ilanlar için otomatik süre dolumu / hatırlatma**
  - `archive_expired_active_items` ile 30 günü aşan aktif ilanlar otomatik `RESOLVED` arşivlenir ve ilan sahibine bildirim gönderilir.
- [x] 🟡 **16. KVKK aydınlatma onayı, hesap silme (`DELETE /api/v1/auth/account`) ve kimlik kartı görsel uyarısı**
  - `KvkkConsentModal.tsx` (kayıt ekranında zorunlu onay kutusu + `Hesabım`), 2 adımlı **Hesabımı ve Verilerimi Kalıcı Sil**, ve `kimlik_kart` / `cuzdan` seçiminde KVKK uyarı bandı.
- [x] 🟡 **17. Takvim seçici, kat/salon detayı ve ilan paylaşma**
  - `DatePickerModal.tsx` Türkçe aylık takvim seçici, `create.tsx` kat/salon/bölüm alanı ve `items/[id].tsx` **İlanı Paylaş** (`Share.share`).
- [x] 🟡 **21. Gerçek öğrenci ilanları ve SUS kullanılabilirlik anketi protokolü**
  - 10 maddelik Türkçe SUS anket formu, puanlama formülü ve 20 ilanlık saha testi protokolü [`docs/SUS_AND_DEMO_RUNBOOK.md`](./SUS_AND_DEMO_RUNBOOK.md) içinde hazırlandı *(canlı öğrenci yanıtlarının toplanması sunum öncesinde yapılacaktır)*.

---

## 4. 🔵 Kod Kalitesi, Dokümantasyon ve Sunum Süreci

- [x] 🔵 **19. Ortak `components/ui/` bileşenlerinin ve `src/utils/binary.ts` modülünün ayrılması**
  - `DatePickerModal.tsx`, `ReportModal.tsx`, `KvkkConsentModal.tsx` ve saf `binary.ts` yardımcıları ayrıştırıldı.
- [x] 🔵 **20. Mobil yardımcı fonksiyonlar (`taxonomy`, `binary/base64/multipart`) için birim testleri**
  - `mobile/tests/mobile_helpers.test.ts` (`npm test` → Node yerleşik test çalıştırıcısı).
- [x] 🔵 **22. Özellik bazlı atomik Git commit disiplini**
  - Değişiklikler özellik gruplarına göre temiz commit komutlarıyla ayrıldı (`docs/CampusFind_Proje_Senligi_Afis.pptx` hariç tutuldu).
- [x] 🔵 **23. `README.md`, `ROADMAP.md` ve `FINAL_PROJECT_REPORT.md` dokümanlarının yeni özelliklerle güncellenmesi**
- [x] 🔵 **24. Sunum günü yedek planı (soğuk başlatma uyandırması + yerel sunucu + kısa demo videosu)**
  - 3 katmanlı sunum günü kontrol listesi [`docs/SUS_AND_DEMO_RUNBOOK.md`](./SUS_AND_DEMO_RUNBOOK.md) içine eklendi.
